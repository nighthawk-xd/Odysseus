const vm = require('node:vm');
const fs = require('node:fs');

test('invalid review stays in place, returns focus and can be corrected',()=>{
  const origin = 'http://localhost:3000';
  const listeners = {};
  const copy = {};
  const dialog = {
    querySelector:selector=>selector==='p' ? copy : {addEventListener:()=>{}},
    addEventListener:(name,fn)=>{listeners[name]=fn;},
    showModal(){this.open=true;}
  };
  const document = {
    getElementById:()=>dialog,
    addEventListener:(name,fn)=>{listeners[name]=fn;}
  };
  const comment = {name:'comment',value:'   loved it   ',isConnected:true,focus:jest.fn()};
  const form = {
    action:origin+'/cruises/reviews',getAttribute:()=> 'post',elements:[comment],
    dispatchEvent:jest.fn()
  };
  const env = vm.createContext({
    document,location:{origin},window:{},URL,Event,TextEncoder,
    FormData:class extends URLSearchParams {
      constructor(){super({kind:'booking',rating:'4',comment:comment.value,cruiseId:'a'.repeat(24)});}
    }
  });
  for (const file of ['form-rules','form-feedback']) {
    vm.runInContext(fs.readFileSync(require.resolve('../public/js/'+file+'.js'),'utf8'),env);
  }
  const submission = {target:form,preventDefault:jest.fn()};
  listeners.submit(submission);
  expect(dialog.open).toBe(true);
  expect(copy.textContent).toContain('10 to 1,200');
  expect(comment.value).toBe('   loved it   ');
  expect(submission.preventDefault).toHaveBeenCalledTimes(1);
  dialog.open=false;
  listeners.close();
  expect(comment.focus).toHaveBeenCalledTimes(1);
  comment.value='I loved the trip.';
  listeners.submit(submission);
  expect(submission.preventDefault).toHaveBeenCalledTimes(1);
  expect(dialog.open).toBe(false);
});
