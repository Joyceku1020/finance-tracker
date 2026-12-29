import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Access } from './access';
import { environment } from '../environments/environment';

export const accessInterceptor: HttpInterceptorFn = (request, next) => {
  const passphrase = inject(Access).getPassphrase();
  const apiUrl = environment.apiUrl;

  if (passphrase && request.url.startsWith(apiUrl)) {
    return next(request.clone({
      setHeaders: { 'X-App-Passphrase': passphrase }
    }));
  }

  return next(request);
};