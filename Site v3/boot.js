'use strict';
/* Kikau's Retrosaria — tema guardado, aplicado antes de a página ser desenhada.
   Ficheiro separado (em vez de <script> inline) para a política CSP poder
   proibir scripts inline. */
try {
  if (localStorage.getItem('kikaus.tema') === 'escuro') document.documentElement.dataset.theme = 'dark';
} catch (error) { /* sem armazenamento: fica o tema claro */ }
