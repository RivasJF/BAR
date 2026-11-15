import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { RegisterBookFormAuthorComponent } from './form-list-author/register-book-form-author.component';
import { RegisterFormVolumeCopieComponent } from './form-volume-copie/register-form-volume-copie.component';
import {
  BookFormOutput,
  RegisterBookService,
} from './register-book-form.service';
import { Book } from '../../model/book/book.model';

@Component({
  imports: [
    FormField,
    FormRoot,
    RegisterBookFormAuthorComponent,
    RegisterFormVolumeCopieComponent,
  ],
  providers: [RegisterBookService],
  selector: 'book-form, register-book-form-component',
  templateUrl: './book-form.component.html',
})
export class RegisterBookFormComponent {
  private readonly _bookFormService = inject(RegisterBookService);

  readonly book = input<Book | null>(null);
  readonly showCancel = input<boolean>(false);
  readonly submitLabel = input<string | null>(null);
  readonly submittingLabel = input<string | null>(null);
  readonly loading = input<boolean>(false);
  readonly error = input<string | null>(null);
  readonly success = input<boolean>(false);
  readonly successMessage = input<string | null>(null);

  readonly formSubmit = output<BookFormOutput>();
  readonly formCancel = output<void>();

  categories = this._bookFormService.categories;
  BookForm = this._bookFormService.registerBookForm;

  readonly isEditMode = computed(() => this.book() !== null);

  constructor() {
    this._bookFormService.onSubmitHandler = (output) => {
      this.formSubmit.emit(output);
    };

    effect(
      () => {
        const currentBook = this.book();
        this._bookFormService.loadBook(currentBook);
      },
      { allowSignalWrites: true }
    );
  }

  onAddAuthor() {
    this._bookFormService.addAuthor();
  }

  onRemoveAuthor(index: number) {
    this._bookFormService.removeAuthor(index);
  }

  onCancel() {
    this.formCancel.emit();
  }

  reset() {
    this._bookFormService.reset();
  }
}

export { RegisterBookFormComponent as BookFormComponent };
