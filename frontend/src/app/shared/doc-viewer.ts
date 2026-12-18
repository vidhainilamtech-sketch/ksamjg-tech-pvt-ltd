import { Component, Injectable, inject, signal } from '@angular/core';

/** Shows an uploaded document (Aadhaar / ID card photo) in an in-page popup instead of a new browser window. */
@Injectable({ providedIn: 'root' })
export class DocViewer {
  readonly doc = signal<{ url: string; name: string; pdf: boolean } | null>(null);
  show(blob: Blob, name: string) {
    this.close();
    this.doc.set({ url: URL.createObjectURL(blob), name, pdf: blob.type === 'application/pdf' });
  }
  close() {
    const d = this.doc();
    if (d) URL.revokeObjectURL(d.url);
    this.doc.set(null);
  }
}

@Component({
  selector: 'app-doc-viewer',
  template: ` @if (v.doc(); as d) {
    <div class="modal-bg" (click)="v.close()">
      <div class="card modal dv" (click)="$event.stopPropagation()">
        <button type="button" class="m-x" (click)="v.close()" aria-label="Close" title="Close">
          ✕
        </button>
        <h3>🪪 {{ d.name }}</h3>
        <div class="frame">
          @if (d.pdf) {
            <p class="muted" style="padding:1rem">PDF document – use Download to open it.</p>
          } @else {
            <img [src]="d.url" [alt]="d.name" />
          }
        </div>
        <div class="row end">
          <a class="btn" [href]="d.url" [download]="d.name">⬇ Download</a>
          <button type="button" class="btn primary" (click)="v.close()">Close</button>
        </div>
      </div>
    </div>
  }`,
  styles: [
    `
      .dv {
        max-width: 640px;
      }
      .frame {
        background: var(--soft);
        border-radius: 12px;
        display: grid;
        place-items: center;
        overflow: hidden;
        min-height: 200px;
      }
      .frame img {
        max-width: 100%;
        max-height: 65vh;
        object-fit: contain;
        display: block;
      }
      .frame iframe {
        width: 100%;
        height: 65vh;
        border: 0;
      }
    `,
  ],
  imports: [],
})
export class DocViewerHost {
  v = inject(DocViewer);
}
