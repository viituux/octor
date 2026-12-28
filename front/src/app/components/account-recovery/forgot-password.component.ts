import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { OctorLogoComponent } from '../shared/octor-logo.component';
import { AuthService } from '../../services/auth.service';
import { isValidEmail } from '../../services/password-rules';

/** Tela pública `/esqueci-senha`: pede o link de recuperação com resposta sempre genérica. */
@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, OctorLogoComponent],
  templateUrl: './forgot-password.component.html',
  styleUrls: ['../login/login.component.css', './recovery.css'],
})
export class ForgotPasswordComponent implements OnInit {
  email = '';
  touched = false;
  loading = false;
  sent = false;
  errorMessage = '';
  successMessage = '';

  constructor(private auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) this.router.navigate(['/guides']);
  }

  get emailEmpty(): boolean {
    return !this.email.trim();
  }

  get emailInvalid(): boolean {
    return !this.emailEmpty && !isValidEmail(this.email);
  }

  get showEmailError(): boolean {
    return this.touched && (this.emailEmpty || this.emailInvalid);
  }

  get emailError(): string {
    if (this.emailEmpty) return 'Digite seu e-mail.';
    if (this.emailInvalid) return 'Digite um e-mail válido, como nome@empresa.com.br.';
    return '';
  }

  submit(): void {
    if (this.loading) return;
    this.touched = true;
    this.errorMessage = '';
    if (this.emailEmpty || this.emailInvalid) return;
    this.loading = true;
    this.auth.requestPasswordReset(this.email.trim()).subscribe({
      next: response => {
        this.loading = false;
        this.sent = true;
        this.successMessage = response?.detail || 'Se existir uma conta com este e-mail, o link de recuperação chegará em alguns minutos. Confira também a caixa de spam.';
      },
      error: error => {
        this.loading = false;
        const detail = error?.error?.detail;
        if (error?.status === 429 && typeof detail === 'string' && detail.includes('Aguarde')) {
          this.errorMessage = detail;
        } else {
          this.errorMessage = 'Não conseguimos enviar o pedido agora. Verifique sua conexão e tente novamente.';
        }
      },
    });
  }

  sendToAnother(): void {
    this.email = '';
    this.touched = false;
    this.sent = false;
    this.errorMessage = '';
    this.successMessage = '';
  }
}
