import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Access } from './access';

export const accessInterceptor: HttpInterceptorFn = (request, next) => {
  const passphrase = inject(Access).getPassphrase();
  const apiUrl = 'https://localhost:7263/api/';

  if (passphrase && request.url.startsWith(apiUrl)) {
    return next(request.clone({
      setHeaders: { 'X-App-Passphrase': passphrase }
    }));
  }

  return next(request);
};