import { Service, signal } from '@angular/core';
import { applyEach, email, form, max, maxLength, min, minLength, pattern, required, SchemaPathTree } from '@angular/forms/signals';
import { DEWEY_CATEGORIES } from '../../../model/deweyCategory.model';


export interface RegisterBookForm {
  cardNumber: string
  callNumber: string
  deweyCategory: string
  copies: number
  volume: number | null
  title: string
  author: string[]
  observations: string
}

@Service()
export class RegisterBookService {

  private readonly registerBookModel = signal<RegisterBookForm>({
    cardNumber: '',
    callNumber: '',
    deweyCategory: '',
    copies: 1,
    volume: null,
    title: '',
    author: [''],
    observations: ''
  });

  categories = DEWEY_CATEGORIES;

  registerBookForm = form(this.registerBookModel, (schema) => {
    pattern(schema.cardNumber, /^\d+$/);

    pattern(schema.callNumber, /^[A-Za-z0-9./\s]+$/);
    maxLength(schema.callNumber, 100);

    required(schema.copies);
    min(schema.copies, 1);

    min(schema.volume, 0);

    maxLength(schema.title, 300);

    maxLength(schema.author, 3, {message: 'You can add up to 3 authors only'});
    applyEach(schema.author, (authorPath: SchemaPathTree<string>) => {
          maxLength(authorPath, 150, {
            message: 'El nombre del autor no puede exceder los 150 caracteres'
          });
        });

    maxLength(schema.observations, 150);
  }, {
    submission: {
      action: async (formValue) => {
        console.log('Form submitted with value:', formValue().value());
      },
      onInvalid: (field) => {
              const firstError = field().errorSummary()[0];
        firstError?.fieldTree().focusBoundControl();
        console.error(firstError.message);
            },
    }
  })

  addAuthor() {
    this.registerBookModel.update((model) => ({
      ...model,
      author: [...model.author, '']
    }))
  }

  removeAuthor(indexToRemove: number) {
      this.registerBookModel.update((model) => ({
        ...model,
        author: model.author.filter((_, index) => index !== indexToRemove)
      }));
    }

}
