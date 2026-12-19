const assert=require("node:assert/strict");
const studio=require("./studio.cjs");
studio(async page=>{
  const result=await page.evaluate(()=>{
    const s = document.querySelector("svg");
    function visible(node){
      for(let el=node;el&&el!==s;el=el.parentElement) {
        if (+getComputedStyle(el).opacity<.5) return false;
      }
      return true;
    }
    const checks=[
      [44,"Покупатель сам","меняет заказ","Добавить товар","Убрать товар"],
      [123,"Перевод · оплачено"],
      [175,"619 ₽","Оплачено"],
      [352,"Сумма пересчитана","автоматически","779 ₽","К доплате","160 ₽"],
      [422,"Korzina сама запросит","доплату","Доплата","160 ₽","Прикрепить чек"],
      [525,"Заказ №1042","К доплате · 160 ₽"],
      [602,"Заказ №1043"],
      [670,"619 ₽","Заказ №1043"],
      [736,"409 ₽","619 ₽","К возврату","210 ₽"],
      [809,"К возврату 210 ₽","Korzina сама запросит","реквизиты","Реквизиты для возврата","Реквизиты","Отправить"],
      [902,"Заказ №1043","К возврату · 210 ₽"],
      [1008,"Изменён покупателем","− 1 × Творог 5% · 300 г","409 ₽","619 ₽","К возврату","210 ₽"],
      [1060,"Итог: 619 ₽ → 409 ₽","Вы вернёте 210 ₽","К возврату","210 ₽"],
      [1164,"Korzina","Бот сообщит продавцу","о доплате или возврате","Попробовать кабинет"]
    ];
    for(const [n,...labels] of checks){
      frame(n);
      const words=Array.from(s.querySelectorAll("text")).filter(visible);
      for (const value of labels) {
        const node=words.find(e=>e.textContent===value);
        if (!node)throw Error("Frame "+n+" missing "+value);
        const b=node.getBoundingClientRect();
        if(b.right>1082 || b.left< -2 || b.top< -2 || b.bottom>1922)throw Error("Cropped "+n+" "+value);
      }
    }
    for(const el of s.querySelectorAll("use")){
      if(!document.getElementById(el.href.baseVal.slice(1)))throw Error("missing reference");
    }
    return [s.width.baseVal.value,s.height.baseVal.value,checks.length];
  });
  assert.deepEqual(result,[1080,1920,14]);
  assert.equal(619+160,779);
  assert.equal(619-210,409);
  console.log("OK",result);
}).catch(e=>{console.error(e);process.exitCode=1});
