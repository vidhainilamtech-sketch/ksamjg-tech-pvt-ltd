import { Directive, ElementRef, OnDestroy, OnInit, inject, input } from '@angular/core';

/** Adds `.in` when the element scrolls into view, for CSS reveal animations. */
@Directive({ selector: '[reveal]' })
export class Reveal implements OnInit, OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  delay = input(0, { alias: 'reveal', transform: (v: unknown) => Number(v) || 0 });
  private io?: IntersectionObserver;

  ngOnInit() {
    const node = this.el.nativeElement as HTMLElement;
    node.classList.add('rv');
    node.style.transitionDelay = `${this.delay()}ms`;
    this.io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            node.classList.add('in');
            this.io?.disconnect();
          }
        }),
      { threshold: 0.15 },
    );
    this.io.observe(node);
  }
  ngOnDestroy() {
    this.io?.disconnect();
  }
}
