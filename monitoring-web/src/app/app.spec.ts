import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  it('bez tokena prikazuje prijavu', () => {
    sessionStorage.clear();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-login')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-monitoring')).toBeNull();
  });
});
