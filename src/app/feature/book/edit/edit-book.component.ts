import {
  Component,
  EventEmitter,
  inject,
  Input,
  Output,
  signal,
} from '@angular/core';
import { Book } from '../model/book/book.model';
import { DomainError, PersistenceError } from '../../../core/error/domain.error';
import { EditBookService } from './edit-book.service';
import { CloseButtonComponent } from '../component/close-button.component';
import { BookFormComponent } from '../component/form-book/register-book-form.component';
import { BookFormOutput } from '../component/form-book/register-book-form.service';

@Component({
  imports: [CloseButtonComponent, BookFormComponent],
  selector: 'edit-book-component',
  templateUrl: './edit-book.component.html',
  host: {
    class:
      'absolute inset-0 z-10 flex items-center justify-center bg-[#222222]/50 backdrop-blur-sm',
  },
})
export class EditBookComponent {
  @Input({ required: true }) book!: Book;
  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<void>();

  private editBookService = inject(EditBookService);

  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<boolean>(false);

  onClose() {
    this.close.emit();
  }

  async onSubmit(output: BookFormOutput) {
    this.loading.set(true);
    this.error.set(null);
    this.success.set(false);

    try {
      await this.editBookService.editBook(this.book, output);
      this.success.set(true);
      this.saved.emit();
    } catch (error) {
      this.error.set(this.resolveErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof PersistenceError) {
      console.error(error.cause);
    }
    if (error instanceof DomainError) {
      return error.message;
    }
    return 'Ocurrió un error inesperado al editar el libro.';
  }
}
