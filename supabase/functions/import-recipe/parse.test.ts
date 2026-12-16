// Lancer : node --experimental-strip-types supabase/functions/import-recipe/parse.test.ts
import assert from 'node:assert/strict'
import { extractRecipe } from './parse.ts'

const html = `<html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"Recipe",
"name":"Tarte au potiron","description":"Une tarte d&#039;automne","recipeYield":["6","6 personnes"],
"prepTime":"PT20M","cookTime":"PT1H5M","image":{"url":"https://ex.fr/t.jpg"},
"recipeIngredient":["1 pâte brisée","500 g de potiron"],"keywords":"automne, Tarte",
"recipeCategory":"Dessert","recipeInstructions":[{"@type":"HowToSection","itemListElement":[
{"@type":"HowToStep","text":"Cuire le potiron."},{"@type":"HowToStep","text":"<p>Garnir la pâte.</p>"}]}]}]}
</script></head></html>`

const r = extractRecipe(html, 'https://www.exemple.fr/tarte')
assert.ok(r)
assert.equal(r.title, 'Tarte au potiron')
assert.equal(r.description, "Une tarte d'automne")
assert.deepEqual(r.ingredients, ['1 pâte brisée', '500 g de potiron'])
assert.deepEqual(r.steps, ['Cuire le potiron.', 'Garnir la pâte.'])
assert.equal(r.prep_minutes, 20)
assert.equal(r.cook_minutes, 65)
assert.equal(r.servings, '6 personnes')
assert.equal(r.photo_url, 'https://ex.fr/t.jpg')
assert.equal(r.source, 'exemple.fr')
assert.deepEqual(r.suggested_tags, ['automne', 'tarte', 'dessert'])
assert.equal(extractRecipe('<html></html>', 'https://a.fr'), null)
console.log('import-recipe : tous les tests passent')
