import { Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';

/** Keeps a CSS variable (e.g. --hdr-h) equal to this element's height, for stacked sticky bars. */
@Directive({ selector: '[heightVar]' })
export class HeightVar implements OnDestroy {
  heightVar = input.required<string>();
  private el = inject(ElementRef<HTMLElement>);
  private ro = new ResizeObserver(() =>
    document.documentElement.style.setProperty(
      this.heightVar(),
      this.el.nativeElement.offsetHeight + 'px',
    ),
  );
  constructor() {
    this.ro.observe(this.el.nativeElement);
  }
  ngOnDestroy() {
    this.ro.disconnect();
  }
}
