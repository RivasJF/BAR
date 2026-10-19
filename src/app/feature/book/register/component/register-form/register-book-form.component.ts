import { Component, inject } from '@angular/core';
import { RegisterBookService } from './register-book-form.service';
import { FormField, FormRoot } from '@angular/forms/signals';
import { RegisterBookFormAuthorComponent } from './register-form-author/register-book-form-author.component';
import { RegisterFormVolumeCopieComponent } from './register-form-volume-copie/register-form-volume-copie.component';

@Component({
  imports: [FormField, FormRoot, RegisterBookFormAuthorComponent, RegisterFormVolumeCopieComponent],
	selector: 'register-book-form-component',
	templateUrl: 'register-book-form.component.html'
})
export class RegisterBookFormComponent {
  private readonly _registerBookService = inject(RegisterBookService);

  categories = this._registerBookService.categories;
  BookForm = this._registerBookService.registerBookForm;

  onAddAuthor() {
    this._registerBookService.addAuthor();
  }

  onRemoveAuthor(index: number) {
    this._registerBookService.removeAuthor(index);
  }

}
