import { Component, inject } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { RegisterBookFormAuthorComponent } from './form-list-author/register-book-form-author.component';
import { RegisterFormVolumeCopieComponent } from './form-volume-copie/register-form-volume-copie.component';
import { RegisterBookService } from './register-book-form.service';
@Component({
  imports: [FormField, FormRoot, RegisterBookFormAuthorComponent, RegisterFormVolumeCopieComponent],
	selector: 'register-book-form-component',
	templateUrl: './book-form.component.html'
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
