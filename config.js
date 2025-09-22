window._config = {
  images: {
    demo: './imgs/demo.jpg', // assign a name for image
    locked: './imgs/locked.jpg',
    unlocked: './imgs/unlocked.jpg',
    open: './imgs/open.jpg',
  },
  status: {
    locked: {
      imgs: ['locked', 'demo'], // array of images (slideshow if more than 1 image)
      dur: 3000, // slideshow duration (ms) set 0 would only show the 1st image
      led: [255, 0, 0], // led color: rgb(0-255)
    },
    unlocked: {
      imgs: ['unlocked'],
      dur: 0,
      led: [0, 255, 0],
    },
    open: {
      imgs: ['open'],
      dur: 0,
      led: [0, 255, 0],
    },
  },
  lock: {
    gpo: {
      locked: 1, // set relay to 1 to lock
      unlocked: 0, // set relay to 0 to unlock
    },
    lockDelay: 1000, // delay to lock when door closed (ms)
    checkInterval: 750, // interval of checking status (ms)
    retrys: 3, // retry times for sending lock/unlock info
  },
  debug: false // set true to print log on screen
};