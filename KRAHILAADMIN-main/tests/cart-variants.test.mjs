import test from 'node:test'
import assert from 'node:assert/strict'
import { readCart, cartKey, setCartVariant } from '../../KRAHILACLOTHINGcustomer-main/src/lib/cart.ts'

test('size/color variants remain distinct through storage and quantity changes',()=>{
 const small={productId:'p1',size:'S',color:'Green',quantity:2}
 const blue={productId:'p1',size:'M',color:'Blue',quantity:1}
 const bag=readCart({[cartKey(small)]:small,[cartKey(blue)]:blue})
 assert.equal(Object.keys(bag).length,2)
 assert.deepEqual(readCart(JSON.parse(JSON.stringify(bag))),bag)
 const changed=setCartVariant(bag,cartKey(small),{quantity:3})
 assert.equal(changed[cartKey(small)].quantity,3);assert.equal(changed[cartKey(blue)].quantity,1)
 const combined=setCartVariant(changed,cartKey(small),{size:'M',color:'Blue'})
 assert.equal(Object.keys(combined).length,1);assert.equal(combined[cartKey(blue)].quantity,4)
})
test('legacy quantities require explicit variant selection instead of invented size/color',()=>{
 const bag=readCart({'p1':2});assert.deepEqual(Object.values(bag),[{productId:'p1',quantity:2,size:'',color:''}])
 assert.deepEqual(readCart({p1:-1,p2:'bad',p3:{quantity:1}}),{})
})
