import { Component, DestroyRef, inject, signal, ViewChild } from '@angular/core';
import { RegisterBookFormComponent } from '../component/form-book/register-book-form.component';
import { BookFormOutput } from '../component/form-book/register-book-form.service';
import { RegisterService } from './register.service';
import { DomainError, PersistenceError } from '../../../core/error/domain.error';

@Component({
  imports: [RegisterBookFormComponent],
  selector: 'register',
  templateUrl: './register.component.html',
  host: {
    class: 'block h-full min-h-0 w-full',
  },
})
export class Register {
  @ViewChild(RegisterBookFormComponent)
  private bookForm?: RegisterBookFormComponent;

  private registerService = inject(RegisterService);
  private destroyRef = inject(DestroyRef);
  private successTimeout: ReturnType<typeof setTimeout> | undefined;

  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<boolean>(false);

  constructor() {
    this.destroyRef.onDestroy(() => this.clearSuccessTimeout());
  }

  async onRegister(data: BookFormOutput) {
    this.clearSuccessTimeout();
    this.loading.set(true);
    this.error.set(null);
    this.success.set(false);

    try {
      await this.registerService.registerBook({
        cardNumber: data.cardNumber,
        callNumber: data.callNumber,
        deweyCategory: data.deweyCategory,
        copies: data.copies,
        volume: data.volume,
        title: data.title,
        observations: data.observations,
        authors: data.authors,
      });
      this.success.set(true);
      this.successTimeout = setTimeout(() => {
        this.success.set(false);
        this.successTimeout = undefined;
      }, 2000);
      this.bookForm?.reset();
    } catch (error) {
      this.error.set(this.resolveErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  private clearSuccessTimeout(): void {
    if (this.successTimeout !== undefined) {
      clearTimeout(this.successTimeout);
      this.successTimeout = undefined;
    }
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof PersistenceError) {
      console.error(error.cause);
    }
    if (error instanceof DomainError) {
      return error.message;
    }
    return 'Ocurrió un error inesperado al registrar el libro.';
  }
}
