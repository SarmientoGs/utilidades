import { Component, computed, inject, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Base64Error, Base64ErrorKind, decodeBase64, encodeBase64, utf8Bytes } from '../../core/base64';

type Mode = 'encode' | 'decode';

interface Result {
  out: string;
  error: Base64ErrorKind | null;
}

@Component({
  selector: 'app-texto-base64',
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatSlideToggleModule,
    MatTooltipModule,
  ],
  templateUrl: './texto-base64.html',
  styleUrl: './texto-base64.scss',
})
export class TextoBase64 {
  private readonly snackBar = inject(MatSnackBar);
  private readonly clipboard = inject(Clipboard);
  private copiedTimer?: ReturnType<typeof setTimeout>;
  private readonly fmt = new Intl.NumberFormat('es-MX');

  readonly mode = signal<Mode>('encode');
  readonly input = signal('');
  readonly urlSafe = signal(false);
  readonly mime = signal(false);
  readonly copied = signal(false);

  readonly isEncode = computed(() => this.mode() === 'encode');

  /** Resultado de la conversión; se recalcula al cambiar entrada, modo u opciones. */
  readonly result = computed<Result>(() => {
    const value = this.input();
    if (!value) return { out: '', error: null };
    try {
      const out = this.isEncode()
        ? encodeBase64(value, { urlSafe: this.urlSafe(), mime: this.mime() })
        : decodeBase64(value);
      return { out, error: null };
    } catch (e) {
      return { out: '', error: e instanceof Base64Error ? e.kind : 'invalid' };
    }
  });

  readonly output = computed(() => this.result().out);
  readonly error = computed(() => this.result().error);
  readonly hasOutput = computed(() => !!this.output() && !this.error());

  readonly inLabel = computed(() => (this.isEncode() ? 'Texto plano' : 'Base64'));
  readonly outLabel = computed(() => (this.isEncode() ? 'Base64' : 'Texto plano'));
  readonly inPlaceholder = computed(() =>
    this.isEncode() ? 'Escribe o pega tu texto…' : 'Pega aquí tu cadena Base64…',
  );

  readonly inChars = computed(() => this.fmt.format(this.input().length));
  readonly inBytes = computed(() => this.fmt.format(utf8Bytes(this.input())));
  readonly outChars = computed(() => this.fmt.format(this.output().length));
  readonly ratioText = computed(() => {
    const inBytes = utf8Bytes(this.input());
    const out = this.output();
    if (!inBytes || !out) return 'sin datos';
    const r = Math.round((utf8Bytes(out) / inBytes - 1) * 100);
    return `${r > 0 ? '+' : ''}${r} % vs. la entrada`;
  });

  /** Cambia entre codificar y decodificar: la salida se limpia y se vuelve a calcular. */
  setMode(mode: Mode): void {
    if (mode === this.mode()) return;
    this.mode.set(mode);
  }

  onInput(event: Event): void {
    this.input.set((event.target as HTMLTextAreaElement).value);
  }

  clear(): void {
    this.input.set('');
  }

  async paste(): Promise<void> {
    try {
      const text = await navigator.clipboard.readText();
      this.input.set(text);
    } catch {
      this.snackBar.open('No se pudo leer el portapapeles. Revisa los permisos del navegador.', 'Cerrar', {
        duration: 3000,
      });
    }
  }

  /** Usa el resultado como nueva entrada e invierte el modo. */
  swap(): void {
    if (!this.hasOutput()) return;
    const out = this.output();
    this.mode.set(this.isEncode() ? 'decode' : 'encode');
    this.input.set(out);
  }

  async copy(): Promise<void> {
    if (!this.hasOutput()) return;
    const text = this.output();
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // Respaldo cuando la API del portapapeles no está disponible o no tiene permiso
      ok = this.clipboard.copy(text);
    }
    if (!ok) {
      this.snackBar.open('No se pudo copiar al portapapeles.', 'Cerrar', { duration: 3000 });
      return;
    }
    this.copied.set(true);
    this.snackBar.open('Copiado al portapapeles', undefined, { duration: 1800 });
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(false), 1800);
  }
}
