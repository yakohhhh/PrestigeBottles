import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateProductDto } from './create-product.dto';
import { ListProductsQueryDto } from './list-products-query.dto';
import { UpdateProductDto } from './update-product.dto';

const VALID_PAYLOAD = {
  name: 'Clos Test',
  description: 'Référence de test',
  price: 120.5,
  compareAtPrice: 150,
  images: ['https://images.unsplash.com/photo-test', '/assets/products/clos-test.jpg'],
  category: 'vins',
  subcategory: 'vins-rouges',
  brand: 'Domaine Test',
  volume: 750,
  alcoholPercentage: 13.5,
  vintage: '2019',
  region: 'Loire',
  stock: 4,
};

async function invalidProperties(type: new () => object, payload: object): Promise<string[]> {
  const errors = await validate(plainToInstance(type, payload), { whitelist: true, forbidNonWhitelisted: true });
  return errors.map((error) => error.property).sort();
}

describe('CreateProductDto', () => {
  it('accepte un payload complet', async () => {
    expect(await invalidProperties(CreateProductDto, VALID_PAYLOAD)).toEqual([]);
  });

  it('exige les champs du modèle produit', async () => {
    expect(await invalidProperties(CreateProductDto, {})).toEqual([
      'alcoholPercentage', 'brand', 'category', 'description', 'name', 'price', 'region', 'stock', 'vintage', 'volume',
    ]);
  });

  it.each([
    ['price', -1],
    ['price', 10.123],
    ['volume', 0],
    ['volume', 750.5],
    ['stock', -2],
    ['alcoholPercentage', 101],
    ['vintage', '19'],
    ['region', 'Mordor'],
    ['slug', 'Pas Un Slug'],
    ['slug', '-chateau'],
    ['category', 'Vins Rouges'],
    ['images', ['javascript:alert(1)']],
    ['images', ['//evil.example/x.png']],
    ['images', ['/\\evil.example/x.png']],
    ['price', ''],
    ['stock', true],
    ['images', Array.from({ length: 11 }, (_, i) => `/assets/${i}.jpg`)],
    ['isActive', 'oui'],
    // Périmètre du site : vins et champagnes, 50 € minimum, 22 % vol. maximum.
    ['price', 49.99],
    ['compareAtPrice', 20],
    ['category', 'spiritueux'],
    ['alcoholPercentage', 40],
    ['volume', 100],
  ])('rejette %s = %j', async (field, value) => {
    expect(await invalidProperties(CreateProductDto, { ...VALID_PAYLOAD, [field]: value })).toEqual([field]);
  });

  it('refuse les champs gérés par le serveur', async () => {
    expect(await invalidProperties(CreateProductDto, { ...VALID_PAYLOAD, id: 'x', createdAt: 'x' })).toEqual(['createdAt', 'id']);
  });

  it('ne convertit pas implicitement les nombres d’un corps JSON', async () => {
    // Avec une conversion implicite, "" deviendrait 0 : un produit gratuit.
    expect(await invalidProperties(CreateProductDto, { ...VALID_PAYLOAD, price: '99.9', stock: '3' })).toEqual(['price', 'stock']);
  });
});

describe('messages d’éligibilité', () => {
  it('explique en français le seuil de prix et le périmètre vins & champagnes', async () => {
    const errors = await validate(plainToInstance(CreateProductDto, { ...VALID_PAYLOAD, price: 12, category: 'spiritueux', alcoholPercentage: 40 }));
    const messages = errors.flatMap((error) => Object.values(error.constraints ?? {}));
    expect(messages).toEqual(expect.arrayContaining([
      expect.stringContaining('au moins 50 €'),
      expect.stringContaining('vins, champagnes'),
      expect.stringContaining('22 % vol.'),
    ]));
  });
});

describe('UpdateProductDto', () => {
  it('accepte une mise à jour partielle et la valide', async () => {
    expect(await invalidProperties(UpdateProductDto, { price: 99 })).toEqual([]);
    expect(await invalidProperties(UpdateProductDto, { price: -1 })).toEqual(['price']);
    expect(await invalidProperties(UpdateProductDto, { price: 49 })).toEqual(['price']);
  });
});

describe('ListProductsQueryDto', () => {
  it('convertit les paramètres de requête et applique les valeurs par défaut', async () => {
    const dto = plainToInstance(ListProductsQueryDto, { page: '2', priceMin: '100', inStock: 'false' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ page: 2, pageSize: 20, priceMin: 100, inStock: false, sortBy: 'createdAt', sortOrder: 'desc' });
  });

  it.each([
    ['page', '0'],
    ['pageSize', '101'],
    ['priceMin', '-5'],
    ['inStock', 'peut-etre'],
    ['sortBy', 'popularity'],
    ['sortOrder', 'up'],
    ['category', 'Vins'],
    ['region', 'Mordor'],
  ])('rejette %s = %s', async (field, value) => {
    expect(await invalidProperties(ListProductsQueryDto, { [field]: value })).toEqual([field]);
  });
});
