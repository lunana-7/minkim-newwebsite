import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const amount = price => Number(String(price).match(/\$(\d+(?:\.\d+)?)/)?.[1]);
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Keep the immediately preceding sale price only when the price goes down.
// Retail/reference prices in the description never count as a prior sale price.
export async function setSalePrice(root, id, nextAmount) {
  if (!/^\d+$/.test(id) || !/^\d+(?:\.\d{1,2})?$/.test(String(nextAmount)) || Number(nextAmount) > 100000) throw Error('Use a valid item ID and a non-negative dollar amount.');
  const sourcePath = join(root, 'src/data/moving-sale/catalog.json');
  const publicPath = join(root, 'public/moving-out-sale/catalog.json');
  const htmlPath = join(root, 'public/moving-out-sale/index.html');
  const catalog = JSON.parse(await readFile(sourcePath, 'utf8'));
  const item = catalog.find(item => item.id === id);
  if (!item || !Number.isFinite(amount(item.price))) throw Error('Item or sale price not found.');
  const oldPrice = item.price, oldAmount = amount(oldPrice), next = Number(nextAmount);
  if (next === oldAmount) return { changed: false, item };
  item.price = oldPrice.replace(/\$\d+(?:\.\d+)?/, `$${next}`);
  if (next < oldAmount) item.previousPrice = oldPrice;
  else delete item.previousPrice;
  const document = await readFile(htmlPath, 'utf8');
  const articlePattern = new RegExp(`<article data-item-id="${id}">[\\s\\S]*?</article>`);
  const article = document.match(articlePattern)?.[0];
  if (!article || !/<b(?: class="sale-price")?>[\s\S]*?<\/b>/.test(article)) throw Error('Product price markup not found.');
  const markup = item.previousPrice
    ? `<b class="sale-price"><del class="previous-price" aria-label="이전 판매가">${escape(item.previousPrice)}</del> <span aria-label="인하된 판매가">${escape(item.price)}</span></b>`
    : `<b>${escape(item.price)}</b>`;
  const updatedArticle = article.replace(/<b(?: class="sale-price")?>[\s\S]*?<\/b>/, markup);
  // Validate all inputs and markup before writing the three synchronized files.
  await writeFile(sourcePath, JSON.stringify(catalog, null, 2));
  await writeFile(publicPath, JSON.stringify(catalog));
  await writeFile(htmlPath, document.replace(article, updatedArticle));
  return { changed: true, item };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = await setSalePrice(process.cwd(), process.argv[2] || '', process.argv[3] || '');
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
