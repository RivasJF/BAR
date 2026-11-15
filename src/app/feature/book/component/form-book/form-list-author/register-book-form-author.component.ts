import { Component, inject, input, output, signal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { RegisterService } from '../../../register/register.service';
import { Author } from '../../../model/author/author.model';

@Component({
  imports: [FormField],
  selector: 'register-book-form-author',
  templateUrl: './register-book-form-author.component.html'
})
export class RegisterBookFormAuthorComponent {
  authorField = input.required<FieldTree<string[], string, 'writable'>>();

  onAdd = output<void>();
  onRemove = output<number>();

  private readonly registerService = inject(RegisterService);

  readonly MAX_AUTHORS = 3;
  readonly MIN_LENGTH_NAME_SEARCH_AUTHOR = 2;
  readonly foundAuthors = signal<Author[]>([]);
  readonly activeAuthorIndex = signal<number | null>(null);

  async searchAuthors(event: Event, index: number) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;

    const name = input.value;
    this.activeAuthorIndex.set(index);
    if (name.trim().length < this.MIN_LENGTH_NAME_SEARCH_AUTHOR) {
      this.foundAuthors.set([]);
      return;
    }

    this.foundAuthors.set(await this.registerService.getAuthorsByName(name));
  }

  selectAuthor(author: Author, index: number) {
    this.authorField()[index]().value.set(author.getName());
    this.foundAuthors.set([]);
    this.activeAuthorIndex.set(null);
  }

  activateAuthorSearch(index: number) {
    this.activeAuthorIndex.set(index);
    this.foundAuthors.set([]);
  }

  authorCount(): number {
    return this.authorField()().value().length;
  }

  authorValue(index: number): string {
    return this.authorField()[index]().value();
  }
}
