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

  decrementVolume() {
    const value = this.volume()().value() ?? 0;
    if (value > 0) {
      this.volume()().value.set(value === 1 ? null : value - 1);
    }
  }

  incrementVolume() {
    const value = this.volume()().value() ?? 0;
    this.volume()().value.set(value + 1);
  }

  decrementCopies() {
    const value = this.copies()().value();
    if (value > 1) {
      this.copies()().value.set(value - 1);
    }
  }

  incrementCopies() {
    this.copies()().value.set(this.copies()().value() + 1);
  }

}
