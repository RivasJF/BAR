import { Injectable, signal } from '@angular/core';
import {
  applyEach,
  form,
  maxLength,
  min,
  pattern,
  required,
  SchemaPathTree,
} from '@angular/forms/signals';
import { DEWEY_CATEGORIES, DeweyCategory } from '../../model/deweyCategory.model';
import { Book } from '../../model/book/book.model';

export interface BookFormData {
  cardNumber: string;
  callNumber: string;
  deweyCategory: string;
  copies: number;
  volume: number | null;
  title: string;
  author: string[];
  observations: string;
}

export type RegisterBookForm = BookFormData;

export interface BookFormOutput {
  cardNumber: number | null;
  callNumber: string | null;
  deweyCategory: DeweyCategory;
  copies: number;
  volume: number | null;
  title: string | null;
  observations: string | null;
  authors: string[];
}

@Injectable()
export class RegisterBookService {
  private readonly bookModel = signal<BookFormData>({
    cardNumber: '',
    callNumber: '',
    deweyCategory: '',
    copies: 1,
    volume: null,
    title: '',
    author: [''],
    observations: '',
  });

  categories = DEWEY_CATEGORIES;

  onSubmitHandler?: (output: BookFormOutput) => Promise<void> | void;

  registerBookForm = form(
    this.bookModel,
    (schema) => {
      pattern(schema.cardNumber, /^\d*$/);

      pattern(schema.callNumber, /^[A-Za-z0-9./\s]*$/);
      maxLength(schema.callNumber, 100);

      required(schema.copies);
      min(schema.copies, 1);

      min(schema.volume, 0);

      maxLength(schema.title, 300);

      maxLength(schema.author, 3, {
        message: 'Puedes agregar hasta un máximo de 3 autores',
      });
      applyEach(schema.author, (authorPath: SchemaPathTree<string>) => {
        maxLength(authorPath, 150, {
          message: 'El nombre del autor no puede exceder los 150 caracteres',
        });
      });

      maxLength(schema.observations, 250);
    },
    {
      submission: {
        action: async (formValue) => {
          if (this.onSubmitHandler) {
            const val = formValue().value();
            const output: BookFormOutput = {
              cardNumber: val.cardNumber.trim() ? Number(val.cardNumber) : null,
              callNumber: val.callNumber.trim() || null,
              deweyCategory:
                val.deweyCategory.trim() !== ''
                  ? (Number(val.deweyCategory) as DeweyCategory)
                  : null,
              copies: Number(val.copies) || 1,
              volume:
                val.volume !== null && val.volume !== undefined && val.volume !== 0
                  ? Number(val.volume)
                  : null,
              title: val.title.trim() || null,
              observations: val.observations.trim() || null,
              authors: val.author
                .map((a) => a.trim())
                .filter((a) => a.length > 0),
            };
            await this.onSubmitHandler(output);
          }
        },
        onInvalid: (field) => {
          const firstError = field().errorSummary()[0];
          firstError?.fieldTree().focusBoundControl();
          console.error(firstError?.message);
        },
      },
    }
  );

  loadBook(book: Book | null) {
    if (!book) {
      this.reset();
      return;
    }

    const authorNames =
      book.authors && book.authors.length > 0
        ? book.authors.map((a) => a.name)
        : [''];

    this.bookModel.set({
      cardNumber: book.cardNumber != null ? String(book.cardNumber) : '',
      callNumber: book.callNumber ?? '',
      deweyCategory:
        book.deweyCategory != null ? String(book.deweyCategory) : '',
      copies: book.copies ?? 1,
      volume: book.volume ?? null,
      title: book.title ?? '',
      author: authorNames,
      observations: book.observations ?? '',
    });
  }

  reset() {
    this.bookModel.set({
      cardNumber: '',
      callNumber: '',
      deweyCategory: '',
      copies: 1,
      volume: null,
      title: '',
      author: [''],
      observations: '',
    });
  }

  addAuthor() {
    this.bookModel.update((model) => {
      if (model.author.length >= 3) return model;
      return {
        ...model,
        author: [...model.author, ''],
      };
    });
  }

  removeAuthor(indexToRemove: number) {
    this.bookModel.update((model) => ({
      ...model,
      author:
        model.author.length > 1
          ? model.author.filter((_, index) => index !== indexToRemove)
          : [''],
    }));
  }
}

export { RegisterBookService as BookFormService };
