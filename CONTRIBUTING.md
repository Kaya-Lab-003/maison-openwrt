# Contributing / Contribuer

## English

**Tested on another router?** Open an issue with the model, hardware version, OpenWrt version, what works and what does not. Remove passwords, keys and public addresses first.

**Changing the code**

1. Edit files in `src/`, never in `dist/`.
2. Texts are written in French in the code. Add the English version to `src/web/i18n/en.json`. `{0}` stands for a variable part.
3. Run `python3 build.py`, then `python3 tests/test_console.py` and `python3 tests/test_update.py`.
4. Any change sent to the router must go through `appliquer()`, which handles the rollback.

**Adding a language:** copy `en.json`, translate it, then open an issue so we can wire up the choice.

## Français

**Testée sur un autre routeur ?** Ouvre un ticket avec le modèle, la version matérielle, la version d'OpenWrt, ce qui marche et ce qui ne marche pas. Retire d'abord les mots de passe, les clés et les adresses publiques.

**Modifier le code**

1. Modifie les fichiers de `src/`, jamais ceux de `dist/`.
2. Les textes sont écrits en français dans le code. Ajoute la version anglaise dans `src/web/i18n/en.json`. `{0}` remplace une partie variable.
3. Lance `python3 build.py`, puis `python3 tests/test_console.py` et `python3 tests/test_update.py`.
4. Tout changement envoyé au routeur doit passer par `appliquer()`, qui gère le retour arrière.

**Ajouter une langue :** copie `en.json`, traduis-le, puis ouvre un ticket pour qu'on branche le choix.
