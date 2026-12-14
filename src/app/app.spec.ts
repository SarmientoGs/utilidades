import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the menu in the design order', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav a.rail__item')];
    const expected = [
      ['Inicio', '/inicio'],
      ['Texto', '/texto'],
      ['Archivo', '/archivo'],
      ['Sombras', '/sombras'],
      ['Jira', '/jira'],
      ['Bcrypt', '/bcrypt'],
      ['JWT', '/jwt'],
    ];
    expect(links).toHaveLength(expected.length);
    expected.forEach(([label, href], i) => {
      expect(links[i].textContent).toContain(label);
      expect(links[i].getAttribute('href')).toBe(href);
    });
  });
});
