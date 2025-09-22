(function(_config, domMain, domLog) {

  // log
  (function() {
    var props = ['log', 'warn', 'info', 'error'];
    var callers = props.reduce(function(pool, prop) {
      pool[prop] = console[prop];
      return pool;
    }, {});
    function padding0(n) { return ('0'+n).slice(-2); }
    function getDate() {
      var date = new Date();
      return [
        [date.getFullYear(), padding0(date.getMonth()+1), padding0(date.getDate())].join('-'),
        [padding0(date.getHours()), padding0(date.getMinutes()), padding0(date.getSeconds())].join(':')
      ].join(' ');
    }
    props.forEach(function(prop) {
      console[prop] = function() {
        if (_config.debug) {
          var dom = document.createElement('p');
          dom.classList.add(prop);
          dom.innerHTML = ('<b>['+getDate()+']</b> '+Array.prototype.join.call(arguments, ', '));
          domLog.appendChild(dom);
          while (domLog.clientHeight < domLog.scrollHeight) {
            domLog.removeChild(domLog.firstChild);
          }
        }
        callers[prop].apply(console, arguments);
      };
    });
  })();

  // restful api
  function callApi(method, api, data) {
    return new Promise(function(resolve, reject) {
      var req = new XMLHttpRequest();
      req.open(method, ('http://localhost:8080/v1/'+api.replace(/^\//, '')), true);
      if (data) {
        req.setRequestHeader('content-type', 'application/json; charset=utf-8');
        data = JSON.stringify(data);
      }
      req.addEventListener('load', function() {
        var result = this.response;
        try { result = JSON.parse(result); } catch (err) {}
        (200===this.status&&resolve||reject)(result);
      });
      req.addEventListener('error', function() {
        reject(new Error('Error'));
      });
      req.addEventListener('timeout', function() {
        console.warn('API timeouted: ['+method+'] ('+api+') '+(data||''));
        setTimeout(function() {
          resolve(callApi(method, api, data));
        }, 1000);
      });
      req.send(data);
    });
  }

  // image
  var setImage = (function(_images, cssShowName) {
    for (var name in _images) {
      var path = _images[name];
      var domImg = document.createElement('div');
      domImg.setAttribute('data-type', 'image');
      domImg.setAttribute('data-name', name);
      domImg.style.backgroundImage = ('url('+path+')');
      domMain.appendChild(domImg);
    }
    return function(name) {
      var targetDom = domMain.querySelector('[data-name="'+name+'"]');
      if (!targetDom.classList.contains(cssShowName)) {
        Array.prototype.forEach.call(domMain.querySelectorAll('.'+cssShowName), function(dom) {
          dom.classList.remove(cssShowName);
        });
        targetDom.classList.add(cssShowName);
        console.log('Image changed: '+name);
      }
    }
  })(_config.images, 'show');

  // status
  var setStatus = (function(_status) {
    function callLed(color) {
      color = { red: color[0], green: color[1], blue: color[2] };
      return Promise.all([
        callApi('POST', '/led/side_led', color),
        callApi('POST', '/led/front_led', color),
      ]);
    }
    var timeoutId = -1;
    return function(status) {
      if (!(status in _status)) {
        return console.warn('Status not exist: '+status);
      }
      var info = _status[status];
      var imgs = info.imgs;
      var dur = Math.max(0, (info.dur||0));
      var led = info.led;
      clearTimeout(timeoutId);
      if (imgs.length && dur) {
        var nextImage = function(index) {
          setImage(imgs[index]);
          timeoutId = setTimeout(function() {
            nextImage((index+1)%imgs.length);
          }, dur);
        };
        nextImage(0);
      } else {
        setImage(imgs[0]);
      }
      if (led) {
        callLed(led);
      }
    };
  })(_config.status);

  // gpio board
  var setGpo = (function(_lock) {
    var gpiList = [];
    var timeoutId = -1;
    function getGpioIds() {
      return callApi('GET', '/hidgpio').then(function(ids) {
        ids = Object.keys(ids);
        return (ids.length&&ids||Promise.reject(new Error('GPIO not connected')));
      });
    }
    function getGpioInfo(id) {
      return callApi('GET', ('/hidgpio/'+id));
    }
    function setGpo(value, times) {
      times = (times||0);
      value = (value&&1||0);
      if (_lock.retrys <= times) {
        return Promise.resolve();
      }
      return getGpioIds().then(function(ids) {
        var id = ids[0];
        return getGpioInfo(id).then(function(gpio) {
          return Promise.all(['relay0'/*, 'relay1'*/].map(function(name) {
            return callApi('POST', ('/hidgpio/'+id), Object.defineProperty({}, name, {
              value: value,
              enumerable: true
            }));
          })).then(function() {
            console.log('GPO: '+value);
          }).catch(function(err) {
            console.log(err.message);
          }).then(function() {
            return setGpo(value, (times+1));
          });
        });
      });
    }
    function getDoorStatus() {
      console.log("getDoorStatus");
      return getGpioIds().then(function(ids) {
        var id = ids[0];
        console.log("getDoorStatus: id:" + id);
        return getGpioInfo(id).then(function(gpio) {
          var gpis = (gpio.input||{})[id];
          for (var prop in gpis) {
            var value = gpis[prop];
            console.log(prop, 'value:' + gpis[prop]);
            if (value !== gpiList[prop]) {
              clearTimeout(timeoutId);
              if (1 === value) {
                console.log('to close...', prop);
                timeoutId = setTimeout(function() {
                  console.log('closed');
                  setGpo(_lock.gpo.locked);
                  setStatus('locked');
                }, _lock.lockDelay);
              } else {
                console.log('opened', prop);
                setStatus('open');
              }
              break;
            }
          }
          gpiList = gpis;
        });
      }).then(function(){}).catch(function(err) {
        console.warn(err.message);
      }).then(function() {
        setTimeout(getDoorStatus, 3000);
      });
    }
    getDoorStatus();
    return setGpo;
  })(_config.lock);

  // nfc
  (function(_lock) {
    var keys = [];
    var down = false;
    document.addEventListener('keydown', function(evt) {
      down = true;
      keys.push(evt.keyCode);
    });
    document.addEventListener('keyup', function(evt) {
      if (!down || 13 !== evt.keyCode) {
        return;
      }
      var id = String.fromCharCode.apply(null, keys.filter(function(keyCode) {
        return (13!==keyCode);
      }));
      keys = [];
      down = false;
      console.log('NFC id: '+id);
      setStatus('unlocked');
      setGpo(_lock.gpo.unlocked);
    });
  })(_config.lock);
  
  setStatus('locked');
  setGpo(_config.lock.gpo.locked);

  window.callApi = callApi;

})(window._config, document.getElementById('app'), document.getElementById('log'));