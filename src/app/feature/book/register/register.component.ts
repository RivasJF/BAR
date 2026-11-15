import { Component} from '@angular/core';
import { RegisterBookFormComponent } from '../component/form-book/register-book-form.component';

@Component({
  imports: [ RegisterBookFormComponent],
  selector: 'register',
  templateUrl: './register.component.html',
  host: {
	  class: 'block h-full min-h-0 w-full',
	},
})
export class Register {

}
