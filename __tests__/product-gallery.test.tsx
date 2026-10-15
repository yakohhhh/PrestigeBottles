import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { getProductBySlug } from "@/lib/catalog/products";

const petrus = getProductBySlug("chateau-petrus-2018")!;

function setup(images = petrus.images) {
  return render(<ProductGallery images={images} productName={petrus.nom} />);
}

const principale = () => screen.getByLabelText(/^Agrandir l'image/);
const vignettes = () => screen.getAllByLabelText(/^Vue \d+ sur/);
const active = () => screen.getByLabelText(/^Vue \d+ sur/, { selector: '[aria-current="true"]' });

describe("ProductGallery", () => {
  it("affiche la première vue et une vignette par image", () => {
    setup();
    expect(vignettes()).toHaveLength(petrus.images.length);
    expect(active()).toHaveAccessibleName(/Vue 1 sur 3/);
    expect(principale()).toHaveAccessibleName(`Agrandir l'image : ${petrus.images[0].alt}`);
  });

  it("change de vue au clic sur une vignette", () => {
    setup();
    fireEvent.click(vignettes()[2]);
    expect(active()).toHaveAccessibleName(/Vue 3 sur 3/);
    expect(principale()).toHaveAccessibleName(`Agrandir l'image : ${petrus.images[2].alt}`);
  });

  it("fait défiler les vues aux flèches du clavier", () => {
    const { container } = setup();
    const racine = container.firstElementChild!;

    fireEvent.keyDown(racine, { key: "ArrowRight" });
    expect(active()).toHaveAccessibleName(/Vue 2 sur 3/);

    fireEvent.keyDown(racine, { key: "ArrowLeft" });
    expect(active()).toHaveAccessibleName(/Vue 1 sur 3/);
  });

  it("boucle aux deux extrémités", () => {
    const { container } = setup();
    const racine = container.firstElementChild!;

    // Depuis la première vue, reculer ramène à la dernière.
    fireEvent.keyDown(racine, { key: "ArrowLeft" });
    expect(active()).toHaveAccessibleName(/Vue 3 sur 3/);

    fireEvent.keyDown(racine, { key: "ArrowRight" });
    expect(active()).toHaveAccessibleName(/Vue 1 sur 3/);
  });

  it("ignore les autres touches", () => {
    const { container } = setup();
    fireEvent.keyDown(container.firstElementChild!, { key: "a" });
    expect(active()).toHaveAccessibleName(/Vue 1 sur 3/);
  });

  it("zoome en suivant le curseur, puis se remet à zéro", () => {
    setup();
    const bouton = principale();
    const image = bouton.querySelector("img")!;

    // jsdom ne calcule pas de layout : getBoundingClientRect renvoie des zéros,
    // on le simule pour vérifier le calcul de l'origine du zoom.
    bouton.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 200 }) as DOMRect;

    fireEvent.mouseMove(bouton, { clientX: 50, clientY: 150 });
    expect(image.style.transform).toBe("scale(2)");
    expect(image.style.transformOrigin).toBe("25% 75%");

    fireEvent.mouseLeave(bouton);
    expect(image.style.transform).toBe("");
  });

  it("ouvre et ferme la vue plein écran", () => {
    setup();
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(principale());
    const dialogue = screen.getByRole("dialog");
    expect(dialogue).toHaveAccessibleName(/Château Pétrus — vue 1 sur 3/);
    expect(screen.getByLabelText("Vue suivante")).toBeInTheDocument();
  });

  it("masque les vignettes et les flèches quand il n'y a qu'une image", () => {
    setup([petrus.images[0]]);
    expect(screen.queryAllByLabelText(/^Vue \d+ sur/)).toHaveLength(0);

    fireEvent.click(principale());
    expect(screen.queryByLabelText("Vue suivante")).toBeNull();
  });

  it("dégrade proprement sans aucune image", () => {
    setup([]);
    expect(screen.queryByLabelText(/^Agrandir l'image/)).toBeNull();
  });
});
