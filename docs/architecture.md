# Arquitectura y patrones de BAR

Esta guía resume la arquitectura visible en el código fuente actual. Está pensada para orientar cambios nuevos siguiendo ejemplos existentes; no describe una arquitectura ideal ni propone refactors.

## Vista general

BAR es una aplicación de escritorio con Angular standalone y Tauri 2. Angular contiene la interfaz, los casos de uso y el acceso a datos de negocio. La aplicación Rust configura Tauri, registra plugins y define las migraciones SQLite; no se observa una API HTTP propia.

```text
Componentes Angular
        ↓
Servicios de feature (casos de uso/orquestación)
        ↓
Contratos de repositorio (InjectionToken)
        ↓
Repositorios SQL ───────→ Cliente de base de datos
        ↓                           ↓
Entidades y mappers           Tauri SQL plugin
                                    ↓
                               SQLite local
```

## Organización del código

- `src/app/core/`: infraestructura compartida; actualmente incluye `DatabaseClient` y los errores de dominio/persistencia.
- `src/app/layout/`: estructura visual que aloja pantallas relacionadas.
- `src/app/feature/`: funcionalidades del producto. La feature de libros contiene componentes, servicios, modelos de dominio, contratos e implementaciones de repositorio y mappers.
- `src-tauri/src/`: configuración de Tauri y migraciones de esquema.
- `src-tauri/tauri.conf.json`: configuración de la aplicación de escritorio y comandos de desarrollo/build del frontend.

Las rutas están declaradas en `src/app/app.routes.ts` y cargan pantallas con `loadComponent`. La ruta `books` utiliza `MainLayout` como contenedor y define rutas hijas para el panel y el registro.

## Flujo y responsabilidades

### Registrar un libro

1. `Register` (`register.component.ts`) recibe el envío del formulario, expone estado de carga/éxito/error con signals y convierte errores a mensajes de interfaz.
2. `RegisterBookFormComponent` y `RegisterBookService` gestionan el formulario, validan campos y transforman sus valores a `BookFormOutput`.
3. `RegisterService` orquesta el caso de uso: crea un `NewBook` mediante su factory y llama al contrato `BookRepository`.
4. `IBookRepository` guarda autores, inserta el libro y crea las relaciones de autoría.
5. `BookMapper` convierte el resultado SQL en una entidad `Book`.

### Buscar libros

1. `Panel` recibe eventos del panel de búsqueda y delega a `PanelService`.
2. `PanelService` invoca el método de búsqueda del contrato `BookRepository`.
3. `IBookRepository` prepara la consulta, recupera los libros y autores relacionados, y entrega entidades mediante `BookMapper`.
4. Las consultas SQL pasan valores como parámetros; los nombres de columna de búsqueda simple se seleccionan desde un mapa de campos permitidos.

## Patrones para cambios nuevos

- **Componentes standalone y rutas diferidas:** declarar imports en el decorador del componente y agregar pantallas con carga diferida en `app.routes.ts`.
- **Separación UI/caso de uso:** mantener en componentes la interacción/estado de presentación; colocar coordinación de operaciones en servicios de la feature.
- **Repositorios por contrato:** definir una interfaz de dominio y su `InjectionToken` cerca del modelo; implementar el contrato en `feature/<dominio>/repostory/` y registrar la implementación en `app.config.ts`.
- **Inyección Angular:** usar `inject()` para dependencias, como en los servicios y repositorios existentes.
- **Entidades y factories:** construir entidades con métodos estáticos `create`; usar tipos `New...` para datos nuevos y validar/normalizar sus invariantes en la factory.
- **Persistencia aislada:** acceder a SQLite a través de `DatabaseClient` (`select`, `execute`), no cargar el plugin SQL desde componentes. Usar placeholders y parámetros para valores SQL.
- **Conversión explícita:** mantener los tipos de filas SQL separados de las entidades y transformar en mappers dedicados.
- **Errores explícitos:** propagar `DomainError`; envolver fallos de persistencia con `PersistenceError` en el repositorio y convertirlos a mensajes de interfaz en el componente.
- **Estado y formularios:** el código actual utiliza Angular Signals y Signal Forms; los componentes de formulario comunican datos mediante outputs y reciben estado/configuración mediante inputs.
- **Pruebas:** las pruebas unitarias se ubican junto a los modelos como `*.spec.ts`; ejecutar `pnpm test`. El build frontend se ejecuta con `pnpm build`.

## Persistencia y esquema

`src/app/core/database/tauriDatabaseClient.service.ts` encapsula `@tauri-apps/plugin-sql` y mantiene una instancia compartida de la conexión `sqlite:test.db`. El token `DATABASE_CLIENT` abstrae al cliente para que las capas consumidoras no dependan directamente del plugin.

`src-tauri/src/lib.rs` registra el plugin SQL y sus migraciones. El esquema actual incluye `autores`, `libros` y la tabla de unión `libros_autores`; las migraciones crean índices y restricciones de integridad referencial. Los cambios de esquema deben expresarse mediante una nueva migración versionada, siguiendo las existentes.

## Referencias principales

- Composición e inyección: `src/app/app.config.ts`
- Rutas: `src/app/app.routes.ts`
- Abstracción SQLite: `src/app/core/database/databaseClient.service.ts`
- Cliente Tauri SQL: `src/app/core/database/tauriDatabaseClient.service.ts`
- Contratos de libro/autor: `src/app/feature/book/model/book/book.repository.ts` y `src/app/feature/book/model/author/author.repository.ts`
- Caso de uso de registro: `src/app/feature/book/register/register.service.ts`
- Repositorios SQL: `src/app/feature/book/repostory/ibook.repository.ts` y `src/app/feature/book/repostory/iauthor.repository.ts`
- Entidad y mapper: `src/app/feature/book/model/book/book.model.ts` y `src/app/feature/book/mapper/book.mapper.ts`
- Esquema SQLite: `src-tauri/src/lib.rs`

