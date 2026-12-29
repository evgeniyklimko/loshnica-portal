const demoPhotos = {
  "demo-news-01": {"image":"https://images.pexels.com/photos/34685835/pexels-photo-34685835.jpeg?cs=srgb&dl=pexels-irina-a-balashova-34685835.jpg&fm=jpg","image_alt":"Сельский пейзаж Гродненской области Беларуси, дом и осенние деревья","image_credit":"Ирина Балашова / Pexels","image_credit_url":"https://www.pexels.com/photo/quaint-belarusian-countryside-house-in-autumn-34685835/"},
  "demo-news-02": {"image":"https://images.pexels.com/photos/24363217/pexels-photo-24363217.jpeg?cs=srgb&dl=pexels-alex-sever-89807754-24363217.jpg&fm=jpg","image_alt":"Торговый прилавок на рождественской ярмарке в Минске","image_credit":"Алекс Север / Pexels","image_credit_url":"https://www.pexels.com/photo/a-market-stall-with-food-at-a-christmas-market-24363217/"},
  "demo-news-03": {"image":"https://images.pexels.com/photos/37363170/pexels-photo-37363170.jpeg?cs=srgb&dl=pexels-alexandr-borovskii-22992925-37363170.jpg&fm=jpg","image_alt":"Улица Минска в вечернем свете","image_credit":"Александр Боровский / Pexels","image_credit_url":"https://www.pexels.com/photo/charming-street-view-in-minsk-at-sunset-37363170/"},
  "demo-history-01": {"image":"https://images.pexels.com/photos/34685835/pexels-photo-34685835.jpeg?cs=srgb&dl=pexels-irina-a-balashova-34685835.jpg&fm=jpg","image_alt":"Сельский пейзаж Гродненской области Беларуси, дом и осенние деревья","image_credit":"Ирина Балашова / Pexels","image_credit_url":"https://www.pexels.com/photo/quaint-belarusian-countryside-house-in-autumn-34685835/"},
  "demo-history-02": {"image":"https://images.pexels.com/photos/37363170/pexels-photo-37363170.jpeg?cs=srgb&dl=pexels-alexandr-borovskii-22992925-37363170.jpg&fm=jpg","image_alt":"Улица Минска в вечернем свете","image_credit":"Александр Боровский / Pexels","image_credit_url":"https://www.pexels.com/photo/charming-street-view-in-minsk-at-sunset-37363170/"},
  "demo-history-03": {"image":"https://images.pexels.com/photos/34685835/pexels-photo-34685835.jpeg?cs=srgb&dl=pexels-irina-a-balashova-34685835.jpg&fm=jpg","image_alt":"Сельский пейзаж Гродненской области Беларуси, дом и осенние деревья","image_credit":"Ирина Балашова / Pexels","image_credit_url":"https://www.pexels.com/photo/quaint-belarusian-countryside-house-in-autumn-34685835/"},
  "demo-people-01": {"image":"https://images.pexels.com/photos/4354568/pexels-photo-4354568.jpeg?cs=srgb&dl=pexels-maksgelatin-4354568.jpg&fm=jpg","image_alt":"Руки мастера за ювелирной работой в мастерской в Беларуси","image_credit":"Максим Гончарёнок / Pexels","image_credit_url":"https://www.pexels.com/photo/hands-of-a-person-holding-a-tube-and-jewelry-making-tools-4354568/"},
  "demo-people-02": {"image":"https://images.pexels.com/photos/34685835/pexels-photo-34685835.jpeg?cs=srgb&dl=pexels-irina-a-balashova-34685835.jpg&fm=jpg","image_alt":"Сельский пейзаж Гродненской области Беларуси, дом и осенние деревья","image_credit":"Ирина Балашова / Pexels","image_credit_url":"https://www.pexels.com/photo/quaint-belarusian-countryside-house-in-autumn-34685835/"},
  "demo-people-03": {"image":"https://images.pexels.com/photos/4354568/pexels-photo-4354568.jpeg?cs=srgb&dl=pexels-maksgelatin-4354568.jpg&fm=jpg","image_alt":"Руки мастера за ювелирной работой в мастерской в Беларуси","image_credit":"Максим Гончарёнок / Pexels","image_credit_url":"https://www.pexels.com/photo/hands-of-a-person-holding-a-tube-and-jewelry-making-tools-4354568/"}
};
const noStockPhotoCategories = new Set(["История", "Люди и истории"]);
module.exports = {
  layout: "post.njk",
  eleventyComputed: {
    permalink: data => `/news/${data.page.fileSlug}/index.html`,
    image: data => noStockPhotoCategories.has(data.category) ? undefined : demoPhotos[data.page.fileSlug]?.image,
    image_alt: data => noStockPhotoCategories.has(data.category) ? undefined : demoPhotos[data.page.fileSlug]?.image_alt,
    image_credit: data => noStockPhotoCategories.has(data.category) ? undefined : demoPhotos[data.page.fileSlug]?.image_credit,
    image_credit_url: data => noStockPhotoCategories.has(data.category) ? undefined : demoPhotos[data.page.fileSlug]?.image_credit_url
  }
};
