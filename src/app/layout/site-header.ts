import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeSwitch } from './theme-switch';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, ThemeSwitch],
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader {}
