/** Guard de recurso: rotas de recursos ocultos na v1 redirecionam para a biblioteca sem expor a tela. */
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { FEATURES } from '../features';

export const manualByUrlGuard: CanActivateFn = () =>
  FEATURES.manualByUrl ? true : inject(Router).createUrlTree(['/guides']);
