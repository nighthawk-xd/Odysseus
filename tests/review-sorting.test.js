const {Review} = require('../src/models');
const {summaries,sortByRating} = require('../src/services/reviews');
afterEach(()=>jest.restoreAllMocks());

test('unrated listings sort last both ways',async()=>{
  jest.replaceProperty(process.env, 'NODE_ENV', 'production');
  jest.spyOn(Review,'aggregate').mockResolvedValue([
    {_id:{cruise:'a',kind:'booking'},average:3,count:2},
    {_id:{cruise:'b',kind:'voyage'},average:5,count:1}
  ]);
  const cruises = ['a','b','c'].map(id=>({id,_id:id}));
  await summaries(cruises);
  expect(cruises[2].reviewStats).toEqual({});
  sortByRating(cruises,'rating-desc');
  expect(cruises.map(c=>c.id)).toEqual(['b','a','c']);
  sortByRating(cruises,'rating-asc');
  expect(cruises.map(c=>c.id)).toEqual(['a','b','c']);
  process.env.NODE_ENV = 'development';
  await summaries(cruises);
  expect(cruises.map(c=>Boolean(c.reviewStats.sample))).toEqual([false,false,true]);
});
