import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  base64ToBytes,
  DETECTED_LABELS,
  detectKind,
  downloadBlob,
  EXT_COLORS,
  FormatId,
  FORMATS,
  humanSize,
  isCompatible,
  parseBase64,
} from '../../core/files';

type Mode = 'toB64' | 'toFile';

interface LoadedFile {
  name: string;
  size: number;
  mime: string;
  b64: string;
}

/** Tamaño máximo permitido para cargar archivos */
const MAX_BYTES = 10 * 1024 * 1024;
/** Caracteres que se muestran en el área de resultado (copiar/descargar usan todo) */
const MAX_SHOWN = 20000;

@Component({
  selector: 'app-archivo-base64',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSlideToggleModule,
    MatTooltipModule,
  ],
  templateUrl: './archivo-base64.html',
  styleUrl: './archivo-base64.scss',
})
export class ArchivoBase64 implements OnDestroy {
  private readonly snackBar = inject(MatSnackBar);
  private readonly clipboard = inject(Clipboard);
  private readonly fmtNum = new Intl.NumberFormat('es-MX');
  private copiedTimer?: ReturnType<typeof setTimeout>;
  private dragDepth = 0;

  readonly formats = FORMATS;
  readonly mode = signal<Mode>('toB64');
  readonly isToB64 = computed(() => this.mode() === 'toB64');

  // ---------- Archivo → Base64 ----------
  readonly file = signal<LoadedFile | null>(null);
  readonly drag = signal(false);
  readonly err = signal('');
  readonly prefix = signal(false);
  readonly copied = signal(false);
  readonly reading = signal(false);

  readonly output = computed(() => {
    const f = this.file();
    if (!f) return '';
    return this.prefix() ? `data:${f.mime};base64,${f.b64}` : f.b64;
  });
  readonly outShown = computed(() => {
    const out = this.output();
    return out.length > MAX_SHOWN ? out.slice(0, MAX_SHOWN) + '…' : out;
  });
  readonly truncated = computed(() => this.output().length > MAX_SHOWN);
  readonly outChars = computed(() => this.fmtNum.format(this.output().length));
  readonly fileExt = computed(() => (this.file()?.name.split('.').pop() ?? '').toLowerCase());
  readonly fileTag = computed(() => {
    const f = this.file();
    const ext = f && f.name.includes('.') ? this.fileExt() : '';
    return (ext || 'BIN').toUpperCase().slice(0, 4);
  });
  readonly fileColor = computed(() => EXT_COLORS[this.fileExt()] ?? '#5B5B66');
  readonly fileSize = computed(() => humanSize(this.file()?.size ?? 0));

  // ---------- Base64 → Archivo ----------
  readonly pasted = signal('');
  readonly fmt = signal<FormatId>('png');
  readonly fname = signal('archivo');

  readonly parsed = computed(() => parseBase64(this.pasted()));
  readonly detected = computed(() => detectKind(this.parsed()));
  readonly detectedLabel = computed(() => {
    const d = this.detected();
    return d ? DETECTED_LABELS[d] : '';
  });
  readonly format = computed(() => FORMATS.find((f) => f.id === this.fmt()) ?? FORMATS[0]);
  readonly isImgFmt = computed(() => this.fmt() === 'png' || this.fmt() === 'jpg');
  readonly isTextFmt = computed(() => this.fmt() === 'txt' || this.fmt() === 'csv');
  readonly pasteInvalid = computed(() => !this.parsed().empty && !this.parsed().valid);
  readonly dlName = computed(() => `${this.fname().trim() || 'archivo'}.${this.format().ext}`);
  readonly outSize = computed(() => (this.parsed().valid ? humanSize(this.parsed().size) : '—'));
  readonly mismatch = computed(
    () => this.parsed().valid && !isCompatible(this.detected(), this.fmt()),
  );
  readonly imgSrc = computed(() =>
    this.parsed().valid && this.isImgFmt()
      ? `data:${this.format().mime};base64,${this.parsed().clean}`
      : '',
  );
  readonly textPreview = computed(() => {
    const p = this.parsed();
    if (!p.valid || !this.isTextFmt()) return '';
    return new TextDecoder('utf-8').decode(base64ToBytes(p.clean, 1200)).slice(0, 700);
  });

  ngOnDestroy(): void {
    clearTimeout(this.copiedTimer);
  }

  setMode(mode: Mode): void {
    this.mode.set(mode);
  }

  // ---------- Carga de archivos ----------
  onDragEnter(e: DragEvent): void {
    e.preventDefault();
    this.dragDepth++;
    this.drag.set(true);
  }

  onDragOver(e: DragEvent): void {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  onDragLeave(e: DragEvent): void {
    e.preventDefault();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) this.drag.set(false);
  }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    this.dragDepth = 0;
    this.drag.set(false);
    const f = e.dataTransfer?.files?.[0];
    if (f) this.readFile(f);
  }

  onFileSelected(e: Event): void {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (f) this.readFile(f);
    input.value = '';
  }

  readFile(f: File): void {
    if (f.size > MAX_BYTES) {
      this.err.set(`El archivo «${f.name}» supera el máximo de 10 MB.`);
      return;
    }
    this.reading.set(true);
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result);
      const i = res.indexOf(',');
      this.file.set({
        name: f.name,
        size: f.size,
        mime: f.type || 'application/octet-stream',
        b64: res.slice(i + 1),
      });
      this.err.set('');
      this.reading.set(false);
    };
    reader.onerror = () => {
      this.err.set('No se pudo leer el archivo.');
      this.reading.set(false);
    };
    reader.readAsDataURL(f);
  }

  removeFile(): void {
    this.file.set(null);
    this.err.set('');
  }

  async copy(): Promise<void> {
    const out = this.output();
    if (!out) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(out);
      ok = true;
    } catch {
      ok = this.clipboard.copy(out);
    }
    if (!ok) {
      this.snackBar.open('No se pudo copiar al portapapeles.', 'Cerrar', { duration: 3000 });
      return;
    }
    this.copied.set(true);
    this.snackBar.open('Base64 copiado al portapapeles', undefined, { duration: 1800 });
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => this.copied.set(false), 1800);
  }

  downloadTxt(): void {
    const f = this.file();
    if (!f) return;
    const base = f.name.replace(/\.[^.]+$/, '') || 'archivo';
    downloadBlob(new Blob([this.output()], { type: 'text/plain' }), `${base}.base64.txt`);
  }

  // ---------- Base64 → Archivo ----------
  onPaste(e: Event): void {
    const value = (e.target as HTMLTextAreaElement).value;
    this.pasted.set(value);
    // Selecciona automáticamente el formato detectado
    const d = detectKind(parseBase64(value));
    if (d && FORMATS.some((f) => f.id === d)) this.fmt.set(d as FormatId);
    else if (d === 'zip' && this.fmt() !== 'docx' && this.fmt() !== 'xlsx') this.fmt.set('docx');
  }

  clearPaste(): void {
    this.pasted.set('');
  }

  pickFormat(id: FormatId): void {
    this.fmt.set(id);
  }

  onName(e: Event): void {
    const input = e.target as HTMLInputElement;
    const clean = input.value.replace(/[\\/:*?"<>|]/g, '');
    if (clean !== input.value) input.value = clean;
    this.fname.set(clean);
  }

  downloadFile(): void {
    const p = this.parsed();
    if (!p.valid) return;
    const bytes = base64ToBytes(p.clean);
    downloadBlob(new Blob([bytes as BlobPart], { type: this.format().mime }), this.dlName());
  }
}
