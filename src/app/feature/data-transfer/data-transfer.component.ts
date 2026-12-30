import { Component, computed, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { join } from "@tauri-apps/api/path";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { invoke } from "@tauri-apps/api/core";
import { DATABASE_CLIENT, DatabaseClient } from "../../core/database/databaseClient.service";

@Component({
  selector: "app-data-transfer",
  imports: [FormsModule],
  templateUrl: "./data-transfer.component.html",
  styleUrl: "./data-transfer.component.css",
  host: {
    class: "block h-full min-h-0 w-full",
  },
})
export class DataTransferComponent {
  private readonly database = inject<DatabaseClient>(DATABASE_CLIENT);

  readonly exportDialogOpen = signal(false);
  readonly exportName = signal("biblioteca-backup");
  readonly directory = signal("");
  readonly itemCount = signal<number | null>(null);
  readonly countLoading = signal(false);
  readonly exporting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly validName = computed(() => {
    const name = this.exportName().trim();
    const baseName = name.toLocaleLowerCase().endsWith(".sqlite")
      ? name.slice(0, -".sqlite".length)
      : name;
    return (
      baseName.trim().length > 0 &&
      !/[\\/:*?"<>|\u0000-\u001f]/.test(name) &&
      name !== "." &&
      name !== ".."
    );
  });
  readonly canCreate = computed(
    () =>
      this.validName() &&
      this.directory().length > 0 &&
      this.itemCount() !== null &&
      !this.countLoading() &&
      !this.exporting(),
  );

  async openExportDialog(): Promise<void> {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.exportDialogOpen.set(true);

    try {
      await this.refreshItemCount();
    } catch (error) {
      this.errorMessage.set(this.describeError(error));
    }
  }

  async retryItemCount(): Promise<void> {
    this.errorMessage.set(null);
    try {
      await this.refreshItemCount();
    } catch (error) {
      this.errorMessage.set(this.describeError(error));
    }
  }

  async selectDirectory(): Promise<void> {
    this.errorMessage.set(null);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Selecciona la carpeta para guardar el backup",
      });
      if (typeof selected === "string") {
        this.directory.set(selected);
      }
    } catch (error) {
      this.errorMessage.set(`No se pudo seleccionar la carpeta. ${this.describeError(error)}`);
    }
  }

  closeExportDialog(): void {
    if (!this.exporting()) {
      this.exportDialogOpen.set(false);
    }
  }

  async createBackup(): Promise<void> {
    if (!this.canCreate()) return;

    this.exporting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    try {
      const fileName = this.normalizedFileName();
      const destinationPath = await join(this.directory(), fileName);
      await this.refreshItemCount();
      let exportedCount: number;

      try {
        exportedCount = await this.invokeExport(destinationPath, false);
      } catch (error) {
        if (!this.isDestinationExistsError(error)) throw error;

        const overwrite = await confirm(
          `Ya existe "${fileName}" en la carpeta seleccionada. ¿Deseas reemplazarlo?`,
          { title: "Confirmar sobrescritura", kind: "warning" },
        );
        if (!overwrite) return;
        exportedCount = await this.invokeExport(destinationPath, true);
      }

      this.itemCount.set(exportedCount);
      this.successMessage.set(
        `Backup creado correctamente (${exportedCount} libros): ${destinationPath}`,
      );
    } catch (error) {
      this.errorMessage.set(`No se pudo crear el backup. ${this.describeError(error)}`);
    } finally {
      this.exporting.set(false);
    }
  }

  private async refreshItemCount(): Promise<number> {
    this.countLoading.set(true);
    try {
      const rows = await this.database.select<{ count: number }>(
        "SELECT COUNT(*) AS count FROM libros;",
      );
      const count = Number(rows[0]?.count);
      if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error("La consulta devolvió un conteo inválido.");
      }
      this.itemCount.set(count);
      return count;
    } catch (error) {
      this.itemCount.set(null);
      throw new Error(`No se pudo consultar la cantidad de libros. ${this.describeError(error)}`);
    } finally {
      this.countLoading.set(false);
    }
  }

  private normalizedFileName(): string {
    const name = this.exportName().trim();
    return name.toLocaleLowerCase().endsWith(".sqlite") ? name : `${name}.sqlite`;
  }

  private async invokeExport(destinationPath: string, overwrite: boolean): Promise<number> {
    return invoke<number>("export_database", { destinationPath, overwrite });
  }

  private isDestinationExistsError(error: unknown): boolean {
    if (typeof error === "string") return error.includes("DESTINATION_EXISTS");
    return error instanceof Error && error.message.includes("DESTINATION_EXISTS");
  }

  private describeError(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === "string") return error;
    return "Ocurrió un error inesperado.";
  }
}
