import { Component} from '@angular/core';
import { RegisterHistorialComponent } from './component/register-historial/register-historial.component';
import { RegisterBookFormComponent } from './component/register-form/register-book-form.component';

@Component({
  imports: [RegisterHistorialComponent, RegisterBookFormComponent],
  selector: 'register',
  templateUrl: './register.component.html',
  host: {
	  class: 'block h-full min-h-0 w-full',
	},
})
export class Register {

}
