const demoPhotos = {
  "demo-announcement-01": {
    "image": "https://images.pexels.com/photos/24363217/pexels-photo-24363217.jpeg?cs=srgb&dl=pexels-alex-sever-89807754-24363217.jpg&fm=jpg",
    "image_alt": "Торговый прилавок на рождественской ярмарке в Минске",
    "image_credit": "Алекс Север / Pexels",
    "image_credit_url": "https://www.pexels.com/photo/a-market-stall-with-food-at-a-christmas-market-24363217/"
  },
  "demo-announcement-02": {
    "image": "https://images.pexels.com/photos/37363170/pexels-photo-37363170.jpeg?cs=srgb&dl=pexels-alexandr-borovskii-22992925-37363170.jpg&fm=jpg",
    "image_alt": "Улица Минска в вечернем свете",
    "image_credit": "Александр Боровский / Pexels",
    "image_credit_url": "https://www.pexels.com/photo/charming-street-view-in-minsk-at-sunset-37363170/"
  },
  "demo-announcement-03": {
    "image": "https://images.pexels.com/photos/34685835/pexels-photo-34685835.jpeg?cs=srgb&dl=pexels-irina-a-balashova-34685835.jpg&fm=jpg",
    "image_alt": "Сельский пейзаж Гродненской области Беларуси, дом и осенние деревья",
    "image_credit": "Ирина Балашова / Pexels",
    "image_credit_url": "https://www.pexels.com/photo/quaint-belarusian-countryside-house-in-autumn-34685835/"
  }
};
module.exports = {
  eleventyComputed: {
    permalink: data => data.isProductionBuild && String(data.page.fileSlug || "").startsWith("demo-") ? false : undefined,
    layout: data => demoPhotos[data.page.fileSlug] ? "demo-detail.njk" : undefined,
    image: data => demoPhotos[data.page.fileSlug]?.image,
    image_alt: data => demoPhotos[data.page.fileSlug]?.image_alt,
    image_credit: data => demoPhotos[data.page.fileSlug]?.image_credit,
    image_credit_url: data => demoPhotos[data.page.fileSlug]?.image_credit_url,
    back_url: data => demoPhotos[data.page.fileSlug] ? "/announcements/" : undefined,
    back_label: data => demoPhotos[data.page.fileSlug] ? "← Вернуться к объявлениям" : undefined
  }
};
