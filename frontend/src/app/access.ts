import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class Access {
  private readonly passphrase = new BehaviorSubject<string | null>(null);
  readonly passphraseChanges = this.passphrase.asObservable();

  setPassphrase(value: string): void {
    this.passphrase.next(value);
  }

  getPassphrase(): string | null {
    return this.passphrase.value;
  }

  clear(): void {
    this.passphrase.next(null);
  }
}