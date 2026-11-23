export type Lang = "fr" | "en";

export const DEFAULT_LANG: Lang = "fr";
export const LANG_STORAGE_KEY = "aicha_lang";

export interface Translations {
  list: string;
  slider: string;
  prev: string;
  next: string;
  previousProduct: string;
  nextProduct: string;
  zoom: string;
  closePreview: string;
  switchLanguage: string;
  piecesNeeded: string;
  sent: string;
  pcs: string;
  placeholder: string;
  submit: string;
  sending: string;
  clear: string;
  decrease: string;
  increase: string;
  sliderLabel: string;
  submitError: string;
  networkError: string;
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  fr: {
    list: "Liste",
    slider: "Diaporama",
    prev: "Préc.",
    next: "Suiv.",
    previousProduct: "Produit précédent",
    nextProduct: "Produit suivant",
    zoom: "Agrandir",
    closePreview: "Fermer l'aperçu",
    switchLanguage: "Changer de langue",
    piecesNeeded: "Nombre de pièces (chiffres uniquement)",
    sent: "Envoyé",
    pcs: "pcs",
    placeholder: "ex. 50",
    submit: "Envoyer",
    sending: "Envoi…",
    clear: "Effacer",
    decrease: "Diminuer les pièces",
    increase: "Augmenter les pièces",
    sliderLabel: "Glisser pour choisir le nombre de pièces",
    submitError: "Impossible d'envoyer la commande. Veuillez réessayer.",
    networkError: "Erreur réseau. Vérifiez votre connexion et réessayez.",
  },
  en: {
    list: "List",
    slider: "Slider",
    prev: "Prev",
    next: "Next",
    previousProduct: "Previous product",
    nextProduct: "Next product",
    zoom: "Zoom",
    closePreview: "Close preview",
    switchLanguage: "Switch language",
    piecesNeeded: "Pieces needed (numbers only)",
    sent: "Sent",
    pcs: "pcs",
    placeholder: "e.g. 50",
    submit: "Submit",
    sending: "Sending…",
    clear: "Clear",
    decrease: "Decrease pieces",
    increase: "Increase pieces",
    sliderLabel: "Slide to choose number of pieces",
    submitError: "Could not send the order. Please try again.",
    networkError: "Network error. Check your connection and try again.",
  },
};
