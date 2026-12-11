import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from '../../services/config.service';
import { ForgotPasswordRequest, PasswordResetMessageResponse, ResetPasswordRequest } from '../models/password-reset.model';

@Injectable({
  providedIn: 'root'
})
export class PasswordResetService {
  private configService = inject(ConfigService);

  private readonly authController = this.configService.config().apiUrl + 'auth/';
  // Anonymous calls: bypass the auth interceptor.
  private readonly rawHttp = new HttpClient(inject(HttpBackend));

  forgotPassword(request: ForgotPasswordRequest): Observable<PasswordResetMessageResponse> {
    return this.rawHttp.post<PasswordResetMessageResponse>(this.authController + 'forgot-password', request);
  }

  resetPassword(request: ResetPasswordRequest): Observable<PasswordResetMessageResponse> {
    return this.rawHttp.post<PasswordResetMessageResponse>(this.authController + 'reset-password', request);
  }
}
