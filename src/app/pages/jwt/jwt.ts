import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  algFamily,
  algOf,
  claimRows,
  decodeJwt,
  describeTime,
  hmacSign,
  secretBytes,
  SigState,
  signatureFormula,
  splitToken,
  strToB64url,
  verifyJwt,
} from '../../core/jwt';

const SAMPLE_SECRET = 'clave-secreta-de-ejemplo-2026';

interface SigView {
  tone: 'ok' | 'bad' | 'warn' | 'neutral';
  icon: string;
  title: string;
  text: string;
}

@Component({
  selector: 'app-jwt',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
  ],
  templateUrl: './jwt.html',
  styleUrl: './jwt.scss',
})
export class Jwt implements OnDestroy {
  private readonly snackBar = inject(MatSnackBar);
  private readonly clipboard = inject(Clipboard);
  private copiedTimer?: ReturnType<typeof setTimeout>;
  private readonly clock = setInterval(() => this.now.set(Date.now()), 30000);
  private destroyed = false;
  /** Contadores para descartar resultados asíncronos viejos */
  private verifySeq = 0;
  private rebuildSeq = 0;

  readonly token = signal('');
  readonly tokenError = signal('');
  readonly headerText = signal('');
  readonly payloadText = signal('');
  readonly headerError = signal('');
  readonly payloadError = signal('');
  readonly secret = signal('');
  readonly showSecret = signal(false);
  readonly secretB64 = signal(false);
  readonly publicKey = signal('');
  readonly sig = signal<SigState>('na');
  readonly copied = signal(false);
  readonly now = signal(Date.now());

  readonly parts = computed(() => splitToken(this.token()));
  readonly tokenLength = computed(() => new Intl.NumberFormat('es-MX').format(this.token().length));
  readonly alg = computed(() => algOf(this.headerText()));
  readonly family = computed(() => algFamily(this.alg()));
  readonly isHmac = computed(() => this.family() === 'hmac');
  readonly needsPublicKey = computed(() => ['rsa', 'pss', 'ecdsa'].includes(this.family()));
  readonly otherAlgText = computed(() => {
    const alg = this.alg();
    if (alg === 'none') return 'Este token no tiene firma, así que no hay clave que verificar.';
    if (alg === '—') return 'Pega un token para saber qué clave necesita.';
    return `La verificación de ${alg} no está disponible en esta pantalla.`;
  });
  readonly canResign = computed(
    () => this.isHmac() && !!this.secret() && !!this.headerText() && this.sig() !== 'ok',
  );
  readonly formula = computed(() => signatureFormula(this.alg()));

  private readonly payload = computed<unknown>(() => {
    try {
      return JSON.parse(this.payloadText());
    } catch {
      return null;
    }
  });
  readonly claims = computed(() => claimRows(this.payload(), this.now()));
  readonly expiry = computed(() => {
    const p = this.payload() as Record<string, unknown> | null;
    if (!p || typeof p !== 'object' || typeof p['exp'] !== 'number') return null;
    const t = describeTime(p['exp'] as number, this.now());
    return { valid: t.diff > 0, text: t.diff > 0 ? `Vigente · expira ${t.rel}` : `Expirado ${t.rel}` };
  });

  readonly sigView = computed<SigView>(() => {
    const alg = this.alg();
    switch (this.sig()) {
      case 'ok':
        return { tone: 'ok', icon: 'check', title: 'Firma verificada', text: 'La firma coincide con la clave proporcionada.' };
      case 'bad':
        return {
          tone: 'bad',
          icon: 'close',
          title: 'Firma inválida',
          text: this.isHmac()
            ? 'La firma no coincide con esta clave. Revisa la clave o pulsa «Firmar con esta clave».'
            : 'La firma no coincide con la clave pública.',
        };
      case 'nokey':
        return {
          tone: 'neutral',
          icon: 'key',
          title: 'Falta la clave',
          text: this.needsPublicKey()
            ? 'Pega la clave pública en formato PEM para verificar.'
            : 'Escribe la clave secreta para verificar la firma.',
        };
      case 'keyerr':
        return { tone: 'bad', icon: 'close', title: 'Clave no válida', text: `La clave no tiene el formato esperado para ${alg}.` };
      case 'none':
        return {
          tone: 'warn',
          icon: 'warning_amber',
          title: 'Token sin firma',
          text: 'alg: none — cualquiera puede modificar este token. No lo aceptes en producción.',
        };
      case 'unsupported':
        return {
          tone: 'warn',
          icon: 'warning_amber',
          title: 'Algoritmo no soportado aquí',
          text: 'Esta pantalla verifica HS, RS, PS y ES en sus variantes 256, 384 y 512.',
        };
      case 'pending':
        return { tone: 'neutral', icon: 'key', title: 'Verificando…', text: 'Calculando la firma.' };
      default:
        return { tone: 'neutral', icon: 'key', title: 'Sin token válido', text: 'Pega un JWT para decodificarlo y verificar su firma.' };
    }
  });

  ngOnDestroy(): void {
    this.destroyed = true;
    clearInterval(this.clock);
    clearTimeout(this.copiedTimer);
  }

  // ---------- Token ----------
  onToken(e: Event): void {
    const value = (e.target as HTMLTextAreaElement).value.replace(/\s+/g, '');
    this.setToken(value);
  }

  private setToken(value: string): void {
    this.rebuildSeq++; // cancela regeneraciones pendientes
    this.token.set(value);
    const d = decodeJwt(value);
    this.tokenError.set(d.error);
    this.headerText.set(d.headerText);
    this.payloadText.set(d.payloadText);
    this.headerError.set('');
    this.payloadError.set('');
    this.verify();
  }

  clearToken(): void {
    this.setToken('');
  }

  async copyToken(): Promise<void> {
    const t = this.token();
    if (!t) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(t);
      ok = true;
    } catch {
      ok = this.clipboard.copy(t);
    }
    if (!ok) {
      this.snackBar.open('No se pudo copiar al portapapeles.', 'Cerrar', { duration: 3000 });
      return;
    }
    this.copied.set(true);
    this.snackBar.open('Token copiado al portapapeles', undefined, { duration: 1800 });
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(false), 1800);
  }

  /** Genera un token HS256 de ejemplo firmado con la clave de ejemplo. */
  async loadSample(): Promise<void> {
    const iat = Math.floor(Date.now() / 1000);
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload = { sub: '1234567890', name: 'Ana López', role: 'admin', iat, exp: iat + 8 * 3600 };
    const data = `${strToB64url(JSON.stringify(header))}.${strToB64url(JSON.stringify(payload))}`;
    const sig = await hmacSign('HS256', new TextEncoder().encode(SAMPLE_SECRET), data);
    if (this.destroyed) return;
    this.secret.set(SAMPLE_SECRET);
    this.secretB64.set(false);
    this.setToken(`${data}.${sig}`);
  }

  // ---------- Clave ----------
  onSecret(e: Event): void {
    this.secret.set((e.target as HTMLInputElement).value);
    this.verify();
  }

  onSecretB64(checked: boolean): void {
    this.secretB64.set(checked);
    this.verify();
  }

  onPublicKey(e: Event): void {
    this.publicKey.set((e.target as HTMLTextAreaElement).value);
    this.verify();
  }

  resign(): void {
    void this.rebuild();
  }

  // ---------- JSON editable ----------
  onHeader(e: Event): void {
    this.headerText.set((e.target as HTMLTextAreaElement).value);
    void this.rebuild();
  }

  onPayload(e: Event): void {
    this.payloadText.set((e.target as HTMLTextAreaElement).value);
    void this.rebuild();
  }

  /**
   * Regenera el token a partir del JSON. Con HS* y clave, vuelve a firmarlo;
   * con otros algoritmos conserva la firma anterior (que dejará de ser válida).
   */
  private async rebuild(): Promise<void> {
    const seq = ++this.rebuildSeq;
    let header: Record<string, unknown>;
    let payload: unknown;
    try {
      header = JSON.parse(this.headerText());
      this.headerError.set('');
    } catch {
      this.headerError.set('JSON no válido en el encabezado.');
      return;
    }
    try {
      payload = JSON.parse(this.payloadText());
      this.payloadError.set('');
    } catch {
      this.payloadError.set('JSON no válido en la carga útil.');
      return;
    }

    const data = `${strToB64url(JSON.stringify(header))}.${strToB64url(JSON.stringify(payload))}`;
    const old = this.token().split('.');
    let sig = old.length === 3 ? old[2] : '';
    const alg = typeof header['alg'] === 'string' ? (header['alg'] as string) : '';
    const secret = secretBytes(this.secret(), this.secretB64());
    if (algFamily(alg) === 'hmac' && this.secret() && secret) {
      try {
        sig = await hmacSign(alg, secret, data);
      } catch {
        /* se conserva la firma anterior */
      }
    } else if (alg === 'none') {
      sig = '';
    }
    if (this.destroyed || seq !== this.rebuildSeq) return;
    this.token.set(`${data}.${sig}`);
    this.tokenError.set('');
    this.verify();
  }

  // ---------- Verificación ----------
  private verify(): void {
    const seq = ++this.verifySeq;
    this.sig.set(this.token() ? 'pending' : 'na');
    void verifyJwt({
      token: this.token(),
      headerText: this.headerText(),
      secret: this.secret(),
      secretIsBase64: this.secretB64(),
      publicKey: this.publicKey(),
    }).then((state) => {
      if (!this.destroyed && seq === this.verifySeq) this.sig.set(state);
    });
  }
}
