use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::{Connection, Row};
use tauri::Manager;

const DATABASE_FILE: &str = "test.db";

#[derive(Serialize)]
pub struct ImportSummary {
    authors_added: usize,
    books_added: usize,
    relationships_added: usize,
    conflicts: Vec<String>,
}

struct Author {
    uuid: String,
    name: String,
    normalized_name: String,
}

struct Book {
    uuid: String,
    card_number: Option<i64>,
    call_number: Option<String>,
    dewey_category: Option<i64>,
    copies: i64,
    volume: Option<i64>,
    title: Option<String>,
    normalized_title: Option<String>,
    observations: Option<String>,
    registered_at: String,
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|path| path.join(DATABASE_FILE))
        .map_err(|error| format!("No se pudo localizar la base de datos: {error}"))
}

fn connection_options(path: &Path) -> SqliteConnectOptions {
    SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(false)
        .foreign_keys(true)
}

fn temporary_backup_path(destination: &Path, prefix: &str) -> PathBuf {
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    destination
        .parent()
        .unwrap_or_else(|| Path::new("."))
        .join(format!(".{prefix}-{}-{nonce}.sqlite", std::process::id()))
}

fn remove_temporary_backup(path: &Path, error: String) -> String {
    match std::fs::remove_file(path) {
        Ok(()) => error,
        Err(cleanup_error) => {
            format!("{error} No se pudo limpiar el archivo temporal: {cleanup_error}")
        }
    }
}

fn commit_backup(
    temporary_path: &Path,
    destination_path: &Path,
    overwrite: bool,
) -> Result<(), String> {
    if destination_path.exists() {
        if !overwrite {
            return Err(remove_temporary_backup(
                temporary_path,
                "DESTINATION_EXISTS".to_string(),
            ));
        }

        let previous_backup = temporary_backup_path(destination_path, "bar-previous-backup");
        if let Err(error) = std::fs::rename(destination_path, &previous_backup) {
            return Err(remove_temporary_backup(
                temporary_path,
                format!("No se pudo resguardar el backup existente: {error}"),
            ));
        }

        if let Err(error) = std::fs::rename(temporary_path, destination_path) {
            let restore_result = std::fs::rename(&previous_backup, destination_path);
            let cleanup_error = std::fs::remove_file(temporary_path).err();
            return match (restore_result, cleanup_error) {
                (Ok(()), None) => Err(format!("No se pudo reemplazar el backup existente: {error}")),
                (Err(restore_error), _) => Err(format!(
                    "No se pudo reemplazar el backup ({error}) ni restaurar el archivo anterior ({restore_error})."
                )),
                (Ok(()), Some(cleanup_error)) => Err(format!(
                    "No se pudo reemplazar el backup ({error}); el archivo anterior fue restaurado, pero falló la limpieza temporal ({cleanup_error})."
                )),
            };
        }

        std::fs::remove_file(previous_backup).map_err(|error| {
            format!("El backup se creó, pero no se pudo retirar el anterior: {error}")
        })?;
        return Ok(());
    }

    std::fs::rename(temporary_path, destination_path).map_err(|error| {
        remove_temporary_backup(
            temporary_path,
            format!("No se pudo guardar el backup en el destino: {error}"),
        )
    })
}

#[tauri::command]
pub async fn export_database(
    app: tauri::AppHandle,
    destination_path: String,
    overwrite: bool,
) -> Result<usize, String> {
    let destination_path = PathBuf::from(destination_path);
    if destination_path.exists() && !overwrite {
        return Err("DESTINATION_EXISTS".to_string());
    }
    let parent = destination_path
        .parent()
        .ok_or_else(|| "La ruta de destino no contiene una carpeta.".to_string())?;
    if !parent.is_dir() {
        return Err("La carpeta de destino no existe o no es accesible.".to_string());
    }
    if destination_path.exists() && !destination_path.is_file() {
        return Err("El destino existe y no es un archivo.".to_string());
    }

    let source_path = database_path(&app)?;
    if !source_path.is_file() {
        return Err("No se encontró la base de datos de la biblioteca.".to_string());
    }
    let temporary_path = temporary_backup_path(&destination_path, "bar-export");

    let mut connection = SqliteConnection::connect_with(&connection_options(&source_path))
        .await
        .map_err(|error| format!("No se pudo abrir la base de datos: {error}"))?;

    if let Err(error) = sqlx::query("VACUUM INTO ?")
        .bind(temporary_path.to_string_lossy().as_ref())
        .execute(&mut connection)
        .await
    {
        let error = format!("No se pudo crear el backup SQLite: {error}");
        let close_result = connection.close().await;
        return Err(match close_result {
            Ok(()) => remove_temporary_backup(&temporary_path, error),
            Err(close_error) => remove_temporary_backup(
                &temporary_path,
                format!("{error} También falló el cierre de SQLite: {close_error}."),
            ),
        });
    }

    connection.close().await.map_err(|error| {
        remove_temporary_backup(
            &temporary_path,
            format!("No se pudo cerrar la base de datos: {error}"),
        )
    })?;

    let count = match count_exported_books(&temporary_path).await {
        Ok(count) => count,
        Err(error) => return Err(remove_temporary_backup(&temporary_path, error)),
    };

    if destination_path.exists() && !overwrite {
        return Err(remove_temporary_backup(
            &temporary_path,
            "DESTINATION_EXISTS".to_string(),
        ));
    }
    commit_backup(&temporary_path, &destination_path, overwrite)?;
    Ok(count)
}

async fn count_exported_books(path: &Path) -> Result<usize, String> {
    let mut connection = SqliteConnection::connect_with(&connection_options(path))
        .await
        .map_err(|error| format!("No se pudo validar el backup generado: {error}"))?;

    let count_result = sqlx::query("SELECT COUNT(*) AS count FROM libros")
        .fetch_one(&mut connection)
        .await
        .map_err(|error| format!("No se pudo contar los libros del backup: {error}"))
        .and_then(|row| {
            row.try_get::<i64, _>("count")
                .map_err(|error| format!("No se pudo leer el conteo del backup: {error}"))
        });
    let close_result = connection
        .close()
        .await
        .map_err(|error| format!("No se pudo cerrar el backup temporal: {error}"));

    let count = count_result?;
    close_result?;
    usize::try_from(count).map_err(|error| format!("El conteo del backup no es válido: {error}"))
}

#[tauri::command]
pub async fn import_database(
    app: tauri::AppHandle,
    source_path: String,
) -> Result<ImportSummary, String> {
    let local_path = database_path(&app)?;
    if !local_path.is_file() {
        return Err("No se encontró la base de datos local.".to_string());
    }

    let mut connection = SqliteConnection::connect_with(&connection_options(&local_path))
        .await
        .map_err(|error| format!("No se pudo abrir la base de datos local: {error}"))?;

    sqlx::query("ATTACH DATABASE ? AS incoming")
        .bind(&source_path)
        .execute(&mut connection)
        .await
        .map_err(|error| format!("No se pudo abrir el backup seleccionado: {error}"))?;

    validate_backup(&mut connection).await?;

    let result = merge_backup(&mut connection).await;
    let detach_result = sqlx::query("DETACH DATABASE incoming")
        .execute(&mut connection)
        .await
        .map_err(|error| format!("No se pudo cerrar el backup: {error}"));

    match (result, detach_result) {
        (Ok(summary), Ok(_)) => {
            connection
                .close()
                .await
                .map_err(|error| format!("No se pudo cerrar la base de datos: {error}"))?;
            Ok(summary)
        }
        (Err(error), _) => Err(error),
        (Ok(_), Err(error)) => Err(error),
    }
}

async fn validate_backup(connection: &mut SqliteConnection) -> Result<(), String> {
    for (table, required_columns) in [
        ("autores", &["uuid", "nombre", "nombre_normalizado"][..]),
        (
            "libros",
            &[
                "uuid",
                "numero_tarjeta",
                "signatura_topografica",
                "categoria_dewey",
                "ejemplares",
                "volumen",
                "titulo",
                "titulo_normalizado",
                "observaciones",
                "fecha_registro",
            ][..],
        ),
        ("libros_autores", &["libro_id", "autor_id"][..]),
    ] {
        let query = format!("PRAGMA incoming.table_info({table})");
        let rows = sqlx::query(&query)
            .fetch_all(&mut *connection)
            .await
            .map_err(|error| format!("No se pudo validar la tabla {table}: {error}"))?;
        let columns: HashSet<String> = rows
            .iter()
            .map(|row| row.get::<String, _>("name"))
            .collect();
        if required_columns
            .iter()
            .any(|column| !columns.contains(*column))
        {
            return Err(format!(
                "El archivo no es un backup compatible: falta la tabla o columnas requeridas de {table}."
            ));
        }
    }
    Ok(())
}

async fn merge_backup(connection: &mut SqliteConnection) -> Result<ImportSummary, String> {
    let mut transaction = connection
        .begin()
        .await
        .map_err(|error| format!("No se pudo iniciar la importación: {error}"))?;
    let mut summary = ImportSummary {
        authors_added: 0,
        books_added: 0,
        relationships_added: 0,
        conflicts: Vec::new(),
    };

    let incoming_authors =
        sqlx::query("SELECT uuid, nombre, nombre_normalizado FROM incoming.autores ORDER BY id")
            .fetch_all(&mut *transaction)
            .await
            .map_err(|error| format!("No se pudieron leer los autores del backup: {error}"))?
            .into_iter()
            .map(|row| Author {
                uuid: row.get("uuid"),
                name: row.get("nombre"),
                normalized_name: row.get("nombre_normalizado"),
            })
            .collect::<Vec<_>>();

    let mut author_ids = HashMap::new();
    let mut conflicted_author_uuids = HashSet::new();
    for author in incoming_authors {
        let existing =
            sqlx::query("SELECT id, nombre, nombre_normalizado FROM autores WHERE uuid = ?")
                .bind(&author.uuid)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(|error| {
                    format!("No se pudo comprobar el autor {}: {error}", author.uuid)
                })?;
        if let Some(row) = existing {
            let id: i64 = row.get("id");
            let name: String = row.get("nombre");
            let normalized_name: String = row.get("nombre_normalizado");
            if name != author.name || normalized_name != author.normalized_name {
                summary.conflicts.push(format!(
                    "Autor {}: el UUID ya existe con datos distintos.",
                    author.uuid
                ));
            }

            author_ids.insert(author.uuid, id);
            continue;
        }

        let name_collision =
            sqlx::query("SELECT uuid FROM autores WHERE nombre = ? OR nombre_normalizado = ?")
                .bind(&author.name)
                .bind(&author.normalized_name)
                .fetch_optional(&mut *transaction)
                .await
                .map_err(|error| format!("No se pudo validar el nombre del autor: {error}"))?;
        if name_collision.is_some() {
            summary.conflicts.push(format!(
                "Autor {}: el nombre ya pertenece a otro registro; se omitió.",
                author.name
            ));
            conflicted_author_uuids.insert(author.uuid);
            continue;
        }

        let inserted =
            sqlx::query("INSERT INTO autores (uuid, nombre, nombre_normalizado) VALUES (?, ?, ?)")
                .bind(&author.uuid)
                .bind(&author.name)
                .bind(&author.normalized_name)
                .execute(&mut *transaction)
                .await
                .map_err(|error| {
                    format!("No se pudo importar el autor {}: {error}", author.uuid)
                })?;
        author_ids.insert(author.uuid, inserted.last_insert_rowid());
        summary.authors_added += 1;
    }

    let incoming_books = sqlx::query(
        "SELECT uuid, numero_tarjeta, signatura_topografica, categoria_dewey, ejemplares, volumen, titulo, titulo_normalizado, observaciones, fecha_registro FROM incoming.libros ORDER BY id",
    )
    .fetch_all(&mut *transaction)
    .await
    .map_err(|error| format!("No se pudieron leer los libros del backup: {error}"))?
    .into_iter()
    .map(|row| Book {
        uuid: row.get("uuid"),
        card_number: row.get("numero_tarjeta"),
        call_number: row.get("signatura_topografica"),
        dewey_category: row.get("categoria_dewey"),
        copies: row.get("ejemplares"),
        volume: row.get("volumen"),
        title: row.get("titulo"),
        normalized_title: row.get("titulo_normalizado"),
        observations: row.get("observaciones"),
        registered_at: row.get("fecha_registro"),
    })
    .collect::<Vec<_>>();

    let incoming_relations = sqlx::query(
        "SELECT b.uuid AS book_uuid, a.uuid AS author_uuid
         FROM incoming.libros_autores relation
         JOIN incoming.libros b ON b.id = relation.libro_id
         JOIN incoming.autores a ON a.id = relation.autor_id",
    )
    .fetch_all(&mut *transaction)
    .await
    .map_err(|error| format!("No se pudieron leer las relaciones del backup: {error}"))?;
    let blocked_book_uuids: HashSet<String> = incoming_relations
        .iter()
        .filter_map(|row| {
            let author_uuid: String = row.get("author_uuid");
            conflicted_author_uuids
                .contains(&author_uuid)
                .then(|| row.get::<String, _>("book_uuid"))
        })
        .collect();

    let mut book_ids = HashMap::new();
    for book in incoming_books {
        let existing = sqlx::query(
            "SELECT id, numero_tarjeta, signatura_topografica, categoria_dewey, ejemplares, volumen, titulo, titulo_normalizado, observaciones, fecha_registro FROM libros WHERE uuid = ?",
        )
        .bind(&book.uuid)
        .fetch_optional(&mut *transaction)
        .await
        .map_err(|error| format!("No se pudo comprobar el libro {}: {error}", book.uuid))?;
        if let Some(row) = existing {
            let id: i64 = row.get("id");
            let differs = row.get::<Option<i64>, _>("numero_tarjeta") != book.card_number
                || row.get::<Option<String>, _>("signatura_topografica") != book.call_number
                || row.get::<Option<i64>, _>("categoria_dewey") != book.dewey_category
                || row.get::<i64, _>("ejemplares") != book.copies
                || row.get::<Option<i64>, _>("volumen") != book.volume
                || row.get::<Option<String>, _>("titulo") != book.title
                || row.get::<Option<String>, _>("titulo_normalizado") != book.normalized_title
                || row.get::<Option<String>, _>("observaciones") != book.observations
                || row.get::<String, _>("fecha_registro") != book.registered_at;
            if differs {
                summary.conflicts.push(format!(
                    "Libro {}: el UUID ya existe con datos distintos.",
                    book.uuid
                ));
            }
            book_ids.insert(book.uuid, id);
            continue;
        }

        if blocked_book_uuids.contains(&book.uuid) {
            summary.conflicts.push(format!(
                "Libro {}: se omitió porque uno de sus autores tiene un conflicto de nombre.",
                book.uuid
            ));
            continue;
        }

        let inserted = sqlx::query(
            "INSERT INTO libros (uuid, numero_tarjeta, signatura_topografica, categoria_dewey, ejemplares, volumen, titulo, titulo_normalizado, observaciones, fecha_registro)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&book.uuid)
        .bind(book.card_number)
        .bind(book.call_number)
        .bind(book.dewey_category)
        .bind(book.copies)
        .bind(book.volume)
        .bind(book.title)
        .bind(book.normalized_title)
        .bind(book.observations)
        .bind(book.registered_at)
        .execute(&mut *transaction)
        .await
        .map_err(|error| format!("No se pudo importar el libro {}: {error}", book.uuid))?;
        book_ids.insert(book.uuid, inserted.last_insert_rowid());
        summary.books_added += 1;
    }

    for relation in incoming_relations {
        let book_uuid: String = relation.get("book_uuid");
        let author_uuid: String = relation.get("author_uuid");
        let (Some(book_id), Some(author_id)) =
            (book_ids.get(&book_uuid), author_ids.get(&author_uuid))
        else {
            continue;
        };
        let inserted = sqlx::query(
            "INSERT INTO libros_autores (libro_id, autor_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
        )
        .bind(book_id)
        .bind(author_id)
        .execute(&mut *transaction)
        .await
        .map_err(|error| format!("No se pudo importar una relación libro-autor: {error}"))?;
        summary.relationships_added += inserted.rows_affected() as usize;
    }

    transaction
        .commit()
        .await
        .map_err(|error| format!("No se pudo confirmar la importación: {error}"))?;

    Ok(summary)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_directory() -> PathBuf {
        let destination = std::env::temp_dir().join("bar-test-destination.sqlite");
        let directory = temporary_backup_path(&destination, "bar-test").with_extension("");
        std::fs::create_dir(&directory).expect("test directory should be created");
        directory
    }

    #[test]
    fn commit_backup_keeps_existing_file_when_overwrite_is_not_allowed() {
        let directory = test_directory();
        let destination = directory.join("backup.sqlite");
        let temporary = directory.join("temporary.sqlite");
        std::fs::write(&destination, b"existing").expect("destination should be written");
        std::fs::write(&temporary, b"new").expect("temporary backup should be written");

        let result = commit_backup(&temporary, &destination, false);

        assert_eq!(result.unwrap_err(), "DESTINATION_EXISTS");
        assert_eq!(std::fs::read(&destination).unwrap(), b"existing");
        assert!(!temporary.exists());
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn commit_backup_replaces_existing_file_after_confirmation() {
        let directory = test_directory();
        let destination = directory.join("backup.sqlite");
        let temporary = directory.join("temporary.sqlite");
        std::fs::write(&destination, b"existing").expect("destination should be written");
        std::fs::write(&temporary, b"new").expect("temporary backup should be written");

        commit_backup(&temporary, &destination, true).unwrap();

        assert_eq!(std::fs::read(&destination).unwrap(), b"new");
        assert!(!temporary.exists());
        std::fs::remove_dir_all(directory).unwrap();
    }
}
