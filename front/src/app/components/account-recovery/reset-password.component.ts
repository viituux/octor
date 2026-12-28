import { Component, OnInit } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { OctorLogoComponent } from '../shared/octor-logo.component';
import { AuthService } from '../../services/auth.service';
import { newPasswordProblem, passwordStrength } from '../../services/password-rules';

/** Tela pública `/redefinir-senha`: recebe o token do e-mail, apaga-o da barra de endereço e grava a nova senha. */
@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, OctorLogoComponent],
  templateUrl: './reset-password.component.html',
  styleUrls: ['../login/login.component.css', './recovery.css'],
})
export class ResetPasswordComponent implements OnInit {
  token = '';
  missingToken = false;
  invalidLink = false;
  password = '';
  confirmation = '';
  showPassword = false;
  showConfirmation = false;
  touched = false;
  loading = false;
  errorMessage = '';
  fieldError = '';
  serverPasswordErrors: string[] = [];

  constructor(private auth: AuthService, private route: ActivatedRoute, private router: Router, private location: Location) {}

  ngOnInit(): void {
    const raw = this.route.snapshot.queryParamMap.get('token') || '';
    // O token só fica em memória; sai imediatamente da barra de endereço e do histórico.
    if (raw) this.location.replaceState('/redefinir-senha');
    this.token = raw.trim();
    this.missingToken = this.token.length < 20;
  }

  get strength(): number {
    return passwordStrength(this.password);
  }

  get localError(): string {
    return newPasswordProblem(this.password, this.confirmation);
  }

  get visibleError(): string {
    return this.localError || this.fieldError || this.serverPasswordErrors.join(' ') || this.errorMessage;
  }

  submit(): void {
    if (this.loading || this.missingToken || !this.password || !this.confirmation) return;
    this.touched = true;
    this.errorMessage = '';
    this.fieldError = '';
    this.serverPasswordErrors = [];
    if (this.localError) return;
    this.loading = true;
    this.auth.confirmPasswordReset({
      token: this.token, new_password: this.password, confirmation: this.confirmation,
    }).subscribe({
      next: response => {
        this.loading = false;
        // O backend revogou todas as sessões; evita que um token antigo no navegador leve direto aos guias.
        this.auth.clearSession();
        this.router.navigate(['/login'], { queryParams: { email: response?.email || undefined, reset: '1' } });
      },
      error: error => {
        this.loading = false;
        const body = error?.error;
        if (Array.isArray(body?.new_password)) {
          this.serverPasswordErrors = body.new_password.map(String);
        } else if (typeof body?.confirmation === 'string') {
          this.fieldError = body.confirmation;
        } else if (error?.status === 400) {
          this.invalidLink = true;
        } else {
          this.errorMessage = 'Não foi possível salvar a nova senha agora. Verifique sua conexão e tente novamente.';
        }
      },
    });
  }
}
