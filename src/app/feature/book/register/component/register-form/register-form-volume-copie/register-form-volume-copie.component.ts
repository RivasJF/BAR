import { Component, input } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';

@Component({
  imports: [FormField],
  selector: 'register-form-volume-copie',
  templateUrl: './register-form-volume-copie.component.html'
})
export class RegisterFormVolumeCopieComponent {
  volume = input.required<FieldTree<number | null, string, 'writable'>>();
  copies = input.required<FieldTree<number, string, 'writable'>>();

  setVolumeToNullWhenZero() {
    if (this.volume()().value() === 0) {
      this.volume()().value.set(null);
    }
  }
}
