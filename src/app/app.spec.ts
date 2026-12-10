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

  it('should render the menu with the Texto item', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const link = (fixture.nativeElement as HTMLElement).querySelector('nav a.rail__item');
    expect(link?.textContent).toContain('Texto');
    expect(link?.getAttribute('href')).toBe('/texto');
    const links = (fixture.nativeElement as HTMLElement).querySelectorAll('nav a.rail__item');
    expect(links[1]?.textContent).toContain('Archivo');
    expect(links[1]?.getAttribute('href')).toBe('/archivo');
    expect(links[2]?.textContent).toContain('Sombras');
    expect(links[2]?.getAttribute('href')).toBe('/sombras');
    expect(links[3]?.textContent).toContain('Jira');
    expect(links[3]?.getAttribute('href')).toBe('/jira');
    expect(links[4]?.textContent).toContain('Bcrypt');
    expect(links[4]?.getAttribute('href')).toBe('/bcrypt');
    expect(links[5]?.textContent).toContain('JWT');
    expect(links[5]?.getAttribute('href')).toBe('/jwt');
  });
});
