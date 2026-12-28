import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE } from '../api-config';
import { DemoGuide, PublicPlan } from './public-demo';

export { FALLBACK_PLAN, formatTokenLimit } from './public-demo';
export type { DemoGuide, DemoStep, PublicPlan } from './public-demo';

/** Consome apenas endpoints públicos de leitura: guia demo e limites do plano Free. */
@Injectable({ providedIn: 'root' })
export class DemoService {
  constructor(private http: HttpClient) {}

  getDemo(): Observable<DemoGuide> {
    return this.http.get<DemoGuide>(`${API_BASE}/public/demo/`);
  }

  getPlan(): Observable<PublicPlan> {
    return this.http.get<PublicPlan>(`${API_BASE}/public/plan/`);
  }
}
