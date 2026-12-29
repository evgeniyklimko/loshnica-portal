const demoPhotos = {
  "demo-job-01": {
    "image": "https://images.pexels.com/photos/4354568/pexels-photo-4354568.jpeg?cs=srgb&dl=pexels-maksgelatin-4354568.jpg&fm=jpg",
    "image_alt": "Руки мастера за ювелирной работой в мастерской в Беларуси",
    "image_credit": "Максим Гончарёнок / Pexels",
    "image_credit_url": "https://www.pexels.com/photo/hands-of-a-person-holding-a-tube-and-jewelry-making-tools-4354568/"
  },
  "demo-job-02": {
    "image": "https://images.pexels.com/photos/4354568/pexels-photo-4354568.jpeg?cs=srgb&dl=pexels-maksgelatin-4354568.jpg&fm=jpg",
    "image_alt": "Руки мастера за ювелирной работой в мастерской в Беларуси",
    "image_credit": "Максим Гончарёнок / Pexels",
    "image_credit_url": "https://www.pexels.com/photo/hands-of-a-person-holding-a-tube-and-jewelry-making-tools-4354568/"
  },
  "demo-job-03": {
    "image": "https://images.pexels.com/photos/24363217/pexels-photo-24363217.jpeg?cs=srgb&dl=pexels-alex-sever-89807754-24363217.jpg&fm=jpg",
    "image_alt": "Торговый прилавок на рождественской ярмарке в Минске",
    "image_credit": "Алекс Север / Pexels",
    "image_credit_url": "https://www.pexels.com/photo/a-market-stall-with-food-at-a-christmas-market-24363217/"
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
    back_url: data => demoPhotos[data.page.fileSlug] ? "/jobs/" : undefined,
    back_label: data => demoPhotos[data.page.fileSlug] ? "← Вернуться к работе и услугам" : undefined
  }
};
