import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Access } from './access';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly access = inject(Access);

  protected savePassphrase(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    this.access.setPassphrase(input.value);
    input.value = '';
  }
}