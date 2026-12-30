import { Component, EventEmitter, OnInit, Output } from '@angular/core';

@Component({
	selector: 'close-button-component',
    template: `
    <button
      type="button"
      class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-400 text-4xl font-light text-red-400 transition-colors duration-300 hover:bg-red-400 hover:text-zinc-900"
      aria-label="Cerrar detalles"
      (click)="onClose()"
    >
        <span class="material-symbols-outlined">close</span>
    </button>
	`
})
export class CloseButtonComponent {
  @Output() close = new EventEmitter<void>();

  onClose() {
    this.close.emit()
  }
}
