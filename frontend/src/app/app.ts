import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Loader } from './core/auth';
import { ToastHost } from './shared/toast';
import { DocViewerHost } from './shared/doc-viewer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastHost, DocViewerHost],
  template: ` <router-outlet />
    <app-toast />
    <app-doc-viewer />
    @if (loader.busy()) {
      <div class="global-loader" role="status" aria-label="Loading">
        <span class="bf-loader"><i class="l"></i><i class="r"></i></span>
      </div>
    }`,
})
export class App {
  loader = inject(Loader);
}
