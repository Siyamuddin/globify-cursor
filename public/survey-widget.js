/**
 * SurveyVoice Widget
 * 
 * JavaScript Widget for embedding surveys
 * 
 * 사용법:
 * <script src="https://your-app.com/survey-widget.js"></script>
 * <script>
 *   SurveyVoice.init({
 *     surveySlug: 'survey-abc12345',
 *     container: '#survey-container',
 *     theme: 'light'
 *   });
 * </script>
 * 
 * 안전성:
 * - 기존 설문 로직 변경 없음
 * - iframe으로 격리되어 완전히 안전
 * - DB 쿼리 변경 없음
 * - 단순히 iframe을 동적으로 생성하는 래퍼
 */

(function() {
  'use strict';

  // 전역 네임스페이스
  window.SurveyVoice = window.SurveyVoice || {};

  // 기본 설정
  const defaults = {
    theme: 'light',
    height: '600px',
    width: '100%',
    border: '1px solid #e5e7eb',
    borderRadius: '8px',
  };

  // Widget 인스턴스 관리
  const instances = new Map();

  /**
   * Widget 초기화
   */
  SurveyVoice.init = function(options) {
    if (!options || !options.surveySlug) {
      console.error('SurveyVoice: surveySlug is required');
      return null;
    }

    const config = {
      ...defaults,
      ...options,
    };

    // Container 찾기
    let container;
    if (typeof config.container === 'string') {
      container = document.querySelector(config.container);
    } else if (config.container instanceof HTMLElement) {
      container = config.container;
    } else {
      console.error('SurveyVoice: container not found');
      return null;
    }

    if (!container) {
      console.error('SurveyVoice: container element not found');
      return null;
    }

    // Base URL 가져오기
    // 우선순위: config > 전역 설정 > 현재 origin > 기본값 (beautyin.site)
    const baseUrl = config.baseUrl || 
                    window.SurveyVoice.baseUrl || 
                    window.location.origin ||
                    'https://beautyin.site';

    // Embed URL 생성
    const embedUrl = `${baseUrl}/embed/${config.surveySlug}`;
    
    console.log('[Widget] Initializing with config:', {
      surveySlug: config.surveySlug,
      baseUrl: baseUrl,
      embedUrl: embedUrl,
      container: config.container
    });

    // iframe 생성
    const iframe = document.createElement('iframe');
    iframe.src = embedUrl;
    iframe.width = config.width;
    iframe.height = config.height;
    iframe.frameBorder = '0';
    iframe.style.border = config.border;
    iframe.style.borderRadius = config.borderRadius;
    // IMPORTANT: iframe allow attribute uses a specific syntax.
    // Use semicolon-separated features (optionally with allowlists).
    // `microphone *` is NOT reliably parsed across browsers.
    iframe.allow = 'microphone; autoplay';
    iframe.title = 'Voice Survey';
    iframe.setAttribute('data-survey-slug', config.surveySlug);

    // Container에 추가
    container.innerHTML = '';
    container.appendChild(iframe);

    // 인스턴스 저장
    const instanceId = 'instance_' + Date.now();
    instances.set(instanceId, {
      iframe,
      container,
      config,
      slug: config.surveySlug,
    });

    // iframe 로드 이벤트 리스너
    iframe.addEventListener('load', function() {
      console.log('[Widget] iframe loaded, src:', iframe.src);
      
      // 부모 창에 로드 완료 알림
      if (config.onLoad) {
        config.onLoad(instanceId);
      }

      // iframe에서 오는 메시지 수신
      window.addEventListener('message', function(event) {
        console.log('[Widget] Received message from iframe:', event.data);
        
        // 보안: origin 확인 (선택사항)
        // if (event.origin !== baseUrl) return;

        if (event.data && event.data.type === 'surveyvoice:loaded') {
          console.log('[Widget] Survey loaded in iframe');
          if (config.onSurveyLoaded) {
            config.onSurveyLoaded(event.data);
          }
        }

        if (event.data && event.data.type === 'surveyvoice:completed') {
          console.log('[Widget] Survey completed');
          if (config.onComplete) {
            config.onComplete(event.data);
          }
        }
      });
    });
    
    // iframe 에러 핸들링
    iframe.addEventListener('error', function(e) {
      console.error('[Widget] iframe load error:', e);
      if (config.onError) {
        config.onError(e);
      }
    });

    // Public API 반환
    return {
      id: instanceId,
      destroy: function() {
        if (container && iframe) {
          container.removeChild(iframe);
          instances.delete(instanceId);
        }
      },
      reload: function() {
        if (iframe) {
          iframe.src = iframe.src; // Reload
        }
      },
      getIframe: function() {
        return iframe;
      },
    };
  };

  /**
   * Widget 제거
   */
  SurveyVoice.destroy = function(instanceId) {
    const instance = instances.get(instanceId);
    if (instance && instance.iframe && instance.container) {
      try {
        instance.container.removeChild(instance.iframe);
      } catch (e) {
        // 이미 제거되었을 수 있음
      }
      instances.delete(instanceId);
    }
  };

  /**
   * Base URL 설정
   */
  SurveyVoice.setBaseUrl = function(url) {
    window.SurveyVoice.baseUrl = url;
  };

  // 자동 초기화 (data-survey-voice 속성이 있는 요소)
  document.addEventListener('DOMContentLoaded', function() {
    const autoInitElements = document.querySelectorAll('[data-survey-voice]');
    autoInitElements.forEach(function(element) {
      const slug = element.getAttribute('data-survey-voice');
      const container = element.getAttribute('data-container') || element;
      
      SurveyVoice.init({
        surveySlug: slug,
        container: container === element ? element : document.querySelector(container),
        theme: element.getAttribute('data-theme') || 'light',
        height: element.getAttribute('data-height') || '600px',
      });
    });
  });

})();

