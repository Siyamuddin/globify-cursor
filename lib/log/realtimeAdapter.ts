import { Campaign, SurveyTurn, SurveyPurpose } from './types';

export interface RealtimeAdapter {
  connect(): Promise<void>;
  disconnect(): void;
  startRecording(): Promise<void>;
  stopRecording(): Promise<{
    transcript: string;
    confidence?: number;
    extracted?: Record<string, unknown>;
    audioBlob?: Blob;
    responseTime?: number; // 응답 시간 (초)
  }>;
  onPartialTranscript(callback: (text: string, confidence?: number) => void): void;
  onConnectionState(callback: (connected: boolean) => void): void;
  onAssistantMessage(callback: (text: string, audio?: string, audioMimeType?: string) => void): void; // Realtime API가 질문을 말할 때 (오디오 포함)
  setSurveyTurns?(turns: SurveyTurn[]): void;
  setPurpose?(purpose: SurveyPurpose): void;
  setSessionInfo?(sessionId: string, responseId: string): void;
  setTurnNumber?(turnNumber: number): void;
  setQuestionAudio?(turnNumber: number, audioBlob: Blob): void;
  getConversationTranscript?(): string; // 전체 대화 transcript 가져오기 (개인정보 추출용)
}

/**
 * GPT Realtime API Adapter - 실제 WebSocket 연결
 */
export class GPTRealtimeAdapter implements RealtimeAdapter {
  private partialTranscriptCallback?: (text: string, confidence?: number) => void;
  private connectionStateCallback?: (connected: boolean) => void;
  private assistantMessageCallback?: (text: string, audio?: string, audioMimeType?: string) => void;
  private ws: WebSocket | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private sessionId: string | null = null;
  private sessionUrl: string | null = null;
  private audioContext: AudioContext | null = null;
  private audioWorkletNode: AudioWorkletNode | null = null;
  public surveyTurns?: SurveyTurn[];

  private config: any = null; // WebSocket 설정 저장
  private apiKey: string | null = null; // API 키 저장

  private async connectWebSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.sessionUrl) {
        reject(new Error('No session URL'));
        return;
      }

      // WebSocket 연결 (Realtime API는 wss:// 사용)
      // sessionUrl이 이미 wss://로 시작하므로 그대로 사용
      const wsUrl = this.sessionUrl.startsWith('wss://') 
        ? this.sessionUrl 
        : this.sessionUrl.replace('https://', 'wss://');
      
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        
        // 연결 후 첫 메시지로 Authorization과 설정 전송
        // OpenAI Realtime API는 첫 메시지에 Authorization을 포함해야 합니다
        if (this.apiKey && this.config) {
          // 첫 메시지: Authorization 헤더를 시뮬레이션하기 위해 특별한 형식으로 전송
          // 실제로는 WebSocket 헤더를 설정할 수 없으므로, 첫 메시지에 포함
          this.ws?.send(JSON.stringify({
            type: 'session.update',
            session: this.config,
            // Authorization을 메시지 본문에 포함 (OpenAI가 지원하는 경우)
            authorization: `Bearer ${this.apiKey}`,
          }));
        } else if (this.config) {
          // API 키가 없으면 설정만 전송
          this.ws?.send(JSON.stringify({
            type: 'session.update',
            session: this.config,
          }));
        }
        
        resolve();
      };

      this.ws.onerror = (error) => {
        reject(error);
      };

      this.ws.onclose = () => {
        this.connectionStateCallback?.(false);
      };

      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          this.handleRealtimeMessage(message);
        } catch (error) {
        }
      };
    });
  }

  private handleRealtimeMessage(message: any): void {
    // Realtime API 이벤트 처리
    // Realtime API는 'event' 필드를 사용합니다
    const eventType = message.event || message.type;
    
    if (eventType === 'response.audio_transcript.delta') {
      // 부분 전사 (사용자 말하는 중)
      const text = message.delta || '';
      if (text && this.partialTranscriptCallback) {
        this.partialTranscriptCallback(text, 0.9);
      }
    } else if (eventType === 'response.audio_transcript.done') {
      // 전사 완료
      const transcript = message.transcript || '';
      if (transcript && this.partialTranscriptCallback) {
        this.partialTranscriptCallback(transcript, 1.0);
      }
    } else if (eventType === 'response.audio.delta') {
      // 오디오 스트림 (TTS) - Realtime API가 말하는 중
      // Realtime API가 자동으로 오디오를 재생하므로 콜백만 호출
      if (this.assistantMessageCallback) {
        // TTS 시작 알림 (텍스트는 나중에 response.done에서 받음)
        this.assistantMessageCallback(''); // 빈 문자열로 시작 알림
      }
    } else if (eventType === 'response.audio.done') {
      // TTS 완료 - Realtime API가 말을 마침
      // 다음 턴 준비 (Realtime API가 자동으로 대화를 이어감)
    } else if (eventType === 'response.done') {
      // 응답 완료 - Realtime API가 한 턴을 마침
      // Realtime API가 자동으로 다음 대화를 이어가므로 여기서는 텍스트만 추출
      if (message.response && message.response.items) {
        // 텍스트 추출
        const textItems = message.response.items.filter((item: any) => 
          item.type === 'message' && item.content
        );
        if (textItems.length > 0 && this.assistantMessageCallback) {
          const text = textItems.map((item: any) => item.content).join(' ');
          this.assistantMessageCallback(text);
        }
      }
    } else if (eventType === 'conversation.item.input_audio_transcription.completed') {
      // 사용자 오디오 전사 완료
      const transcript = message.transcript || '';
      if (transcript && this.partialTranscriptCallback) {
        this.partialTranscriptCallback(transcript, 1.0);
      }
    } else if (eventType === 'error') {
    } else if (eventType === 'session.created') {
      // 세션 생성 완료
    } else {
      // 기타 이벤트 로깅 (디버깅용)
    }
  }

  private playAudioChunk(audioData: string): void {
    // Base64 디코딩된 PCM16 오디오 데이터 재생
    // Realtime API는 이미 오디오를 재생하므로 여기서는 상태만 업데이트
    // 실제 재생은 Realtime API WebSocket이 자동으로 처리
    // 필요시 Web Audio API로 재생할 수 있지만, Realtime API가 자동 처리함
  }

  async connect(): Promise<void> {
    // GPTRealtimeAdapter는 현재 사용하지 않음 (GeminiAdapter 사용)
    throw new Error('GPTRealtimeAdapter is not implemented. Use GeminiAdapter instead.');
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
      this.mediaRecorder = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.connectionStateCallback?.(false);
  }

  async startRecording(): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket not connected');
    }

    try {
      // Get microphone access
      this.stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          channelCount: 1,
          sampleRate: 24000,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });

      // Set up audio processing and send to WebSocket
      // 실제 구현은 AudioWorklet을 사용하여 PCM16으로 변환 후 전송
      // 여기서는 간단히 처리
      
      // Send input_audio_buffer.append event to start sending audio
      this.ws.send(JSON.stringify({
        type: 'input_audio_buffer.append',
        audio: '', // 실제 오디오 데이터는 AudioWorklet에서 전송
      }));

      // Send conversation.item.create to start user turn
      this.ws.send(JSON.stringify({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
        },
      }));

    } catch (error: any) {
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        throw new Error('Microphone permission denied');
      }
      throw error;
    }
  }

  async stopRecording(): Promise<{
    transcript: string;
    confidence?: number;
    extracted?: any;
    audioBlob?: Blob;
    responseTime?: number;
  }> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket not connected');
    }

    // Stop stream
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }

    // Realtime API는 server_vad를 사용하므로 자동으로 턴 감지
    // 사용자가 말을 멈추면 자동으로 처리됨
    // 여기서는 녹음을 중지하고 Realtime API가 응답을 생성하도록 함
    
    // Note: 실제로는 Realtime API가 자동으로 대화를 이어가므로
    // 여기서는 단순히 녹음을 중지하고 전사는 WebSocket 메시지로 받음
    
    // Return transcript (will be received via WebSocket messages)
    return {
      transcript: '', // WebSocket에서 받은 전사 사용
      confidence: 1.0,
      extracted: {},
      responseTime: undefined,
    };
  }

  onPartialTranscript(callback: (text: string, confidence?: number) => void): void {
    this.partialTranscriptCallback = callback;
  }

  onConnectionState(callback: (connected: boolean) => void): void {
    this.connectionStateCallback = callback;
  }

  onAssistantMessage(callback: (text: string) => void): void {
    this.assistantMessageCallback = callback;
  }
}

/**
 * Gemini API Adapter - REST API 기반 (WebSocket 인증 문제 해결)
 */
/**
 * 허용된 question_intent 값 목록 (데이터베이스 제약 조건과 일치)
 */
function getAllowedIntents(): string[] {
  const baseIntents = [
    // Product Decision intents
    'repurchase_intent',
    'complaint_elements',
    'improvement_request',
    'perceived_efficacy',
    'usage_context',
    'emotional_intensity',
    'discontinuation_risk',
    'first_impression',
    
    // Message Decision intents
    'message_alignment',
    'customer_language',
    'expectation_gap',
    'pre_use_expectation',
    'actual_impression',
    'positive_reactions',
    'marketing_mentions',
    
    // Portfolio Decision intents
    'portfolio_position',
    'switching_intent',
    'switching_resistance',
    'comparison_products',
    'unique_value',
    'role_perception',
    
    // Personal Info intents
    'personal_info_skin_type',
    'personal_info_skin_concerns',
    'personal_info_age',
    'personal_info_gender',
    'personal_info_location',
    
    // Legacy intents (호환성 유지)
    'marketing_alignment',
    'switching_context'
  ];
  
  // base intents + follow_up_${baseIntent} 형태의 모든 조합
  const followUpIntents = baseIntents.map(intent => `follow_up_${intent}`);
  
  return [...baseIntents, ...followUpIntents];
}

export class GeminiAdapter implements RealtimeAdapter {
  private partialTranscriptCallback?: (text: string, confidence?: number) => void;
  private connectionStateCallback?: (connected: boolean) => void;
  private assistantMessageCallback?: (text: string, audio?: string, audioMimeType?: string) => void;
  private isConnected = false;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  public surveyTurns?: SurveyTurn[];
  public purpose?: SurveyPurpose;
  public campaign?: Campaign;
  
  // 오디오 저장을 위한 상태
  private currentQuestionText: string = '';
  private currentQuestionAudio: Blob | null = null;
  private currentTurnNumber: number = 0;
  private sessionId: string | null = null;
  private responseId: string | null = null;
  private currentSurveyTurnId: string | null = null; // 현재 질문에 해당하는 survey_turn ID
  
  // 질문-답변 쌍 저장 (답변이 들어오면 사용)
  private pendingQuestionAnswerPair: {
    questionText: string;
    questionAudio: Blob | null;
    surveyTurnId: string | null;
    turnNumber: number;
    questionIntent?: string; // collection_intent
    parentIntent?: string; // 꼬리질문인 경우 부모 질문의 intent
  } | null = null;
  
  // 이전 질문의 intent를 추적 (꼬리질문 처리용)
  private lastQuestionIntent: string | undefined = undefined;
  // 마지막 코어 질문의 surveyTurnId를 추적 (팔로업 질문이 부모 질문의 ID를 사용하도록)
  private lastSurveyTurnId: string | null = null;
  // 처리된 코어 질문 인덱스 추적 (질문 순서 기반 매칭용)
  private processedCoreQuestionIndex: number = -1; // -1은 아직 처리된 코어 질문이 없음을 의미
  
  // 응답 시간 측정을 위한 시작 시간
  private responseStartTime: number | null = null;
  
  // 전체 대화 transcript 가져오기 (개인정보 추출용)
  public getConversationTranscript(): string {
    return this.conversationHistory
      .map(msg => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
      .join('\n');
  }
  
  // 콜백 설정
  setSessionInfo(sessionId: string, responseId: string) {
    this.sessionId = sessionId;
    this.responseId = responseId;
  }
  
  setTurnNumber(turnNumber: number) {
    this.currentTurnNumber = turnNumber;
  }

  setSurveyTurns(turns: SurveyTurn[]): void {
    this.surveyTurns = turns;
  }

  setPurpose(purpose: SurveyPurpose): void {
    this.purpose = purpose;
  }

  setCampaign(campaign: Campaign): void {
    this.campaign = campaign;
  }

  async connect(): Promise<void> {
    this.isConnected = true;
    this.connectionStateCallback?.(true);
    
    // Gemini는 연결이 필요 없지만, 첫 질문을 Gemini API로 즉시 생성 (지연 최소화)
    // setTimeout 제거하여 즉시 시작
    (async () => {
      try {
        // 첫 질문을 Gemini API로 생성
        const geminiResponse = await fetch('/api/gemini/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: 'Start the conversation with a warm greeting and ask about their first experience.',
            conversationHistory: [],
            surveyTurns: this.surveyTurns || [],
            purpose: this.purpose,
            campaign: this.campaign,
          }),
        });

        const geminiData = await geminiResponse.json();
        
        if (geminiResponse.ok && geminiData.response && this.assistantMessageCallback) {
          // 첫 질문 정보 저장
          this.currentQuestionText = geminiData.response;
          this.currentTurnNumber = 1; // 첫 질문은 turn 1
          
          // 첫 질문의 survey_turn_id 찾기
          if (this.surveyTurns && this.surveyTurns.length > 0) {
            const firstTurn = this.surveyTurns[0];
            this.currentSurveyTurnId = firstTurn.id || null;
            this.lastSurveyTurnId = firstTurn.id || null; // 초기화
            this.processedCoreQuestionIndex = -1; // 초기화
          }
          
          // 첫 질문의 question_intent 가져오기
          let firstQuestionIntent: string | undefined = undefined;
          if (this.surveyTurns && this.surveyTurns.length > 0) {
            const firstTurn = this.surveyTurns[0];
            const collectionIntent = (firstTurn as any).collectionIntent;
            const allowedIntents = getAllowedIntents();
            if (collectionIntent && allowedIntents.includes(collectionIntent)) {
              firstQuestionIntent = collectionIntent;
            }
          }
          
          // 첫 질문을 pendingQuestionAnswerPair에 저장 (답변이 들어오면 사용)
          this.pendingQuestionAnswerPair = {
            questionText: geminiData.response,
            questionAudio: null, // 나중에 TTS 오디오로 업데이트됨
            surveyTurnId: this.currentSurveyTurnId || (this.surveyTurns && this.surveyTurns.length > 0 ? this.surveyTurns[0].id : null),
            turnNumber: 1,
            questionIntent: firstQuestionIntent, // 첫 질문의 intent도 저장
          };
          
          // Gemini 오디오가 있으면 저장
          if (geminiData.audio) {
            fetch(`data:${geminiData.audioMimeType || 'audio/mpeg'};base64,${geminiData.audio}`)
              .then(res => res.blob())
              .then(blob => {
                this.currentQuestionAudio = blob;
                // pendingQuestionAnswerPair에도 저장
                if (this.pendingQuestionAnswerPair) {
                  this.pendingQuestionAnswerPair.questionAudio = blob;
                }
              })
              .catch(() => {});
          }
          
          this.assistantMessageCallback(
            geminiData.response,
            geminiData.audio,
            geminiData.audioMimeType
          );
        } else {
          // Fallback to first question
          const firstQuestion = this.surveyTurns?.find(t => t.type === 'voice')?.text || 
            'Hi! I\'d love to hear about your experience with our product. Tell me about your first time using it.';
          this.currentQuestionText = firstQuestion;
          this.currentTurnNumber = 1;
          
          if (this.surveyTurns && this.surveyTurns.length > 0) {
            const firstTurn = this.surveyTurns[0];
            this.currentSurveyTurnId = firstTurn.id || null;
            this.lastSurveyTurnId = firstTurn.id || null; // 초기화
            this.processedCoreQuestionIndex = -1; // 초기화
          }
          
          if (this.assistantMessageCallback) {
            this.assistantMessageCallback(firstQuestion);
          }
        }
      } catch (error) {
        // Fallback to first question
        const firstQuestion = this.surveyTurns?.find(t => t.type === 'voice')?.text || 
          'Hi! I\'d love to hear about your experience with our product. Tell me about your first time using it.';
        this.currentQuestionText = firstQuestion;
        this.currentTurnNumber = 1;
        
        if (this.surveyTurns && this.surveyTurns.length > 0) {
          const firstTurn = this.surveyTurns[0];
          this.currentSurveyTurnId = firstTurn.id || null;
        }
        
        if (this.assistantMessageCallback) {
          this.assistantMessageCallback(firstQuestion);
        }
      }
    })();
  }

  disconnect(): void {
    this.isConnected = false;
    this.connectionStateCallback?.(false);
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
      this.mediaRecorder = null;
    }
  }

  async startRecording(): Promise<void> {
    if (!this.isConnected) {
      throw new Error('Not connected');
    }

    try {
      // 행사장/노이즈 환경을 위한 최적화된 오디오 설정
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true, // 에코 제거 (행사장에서 중요)
        noiseSuppression: true, // 노이즈 억제 (배경 소음 제거)
        autoGainControl: true, // 자동 게인 제어 (일정한 볼륨 유지)
        sampleRate: 48000, // 높은 샘플레이트로 품질 향상 (노이즈 환경에서 더 정확)
        channelCount: 1, // 모노 (스테레오는 불필요하고 파일 크기만 증가)
      };

      // Chrome 전용 향상 옵션 (타입 안전하게 추가)
      const chromeOptions: any = {
        googEchoCancellation: true, // Chrome 전용: 향상된 에코 제거
        googNoiseSuppression: true, // Chrome 전용: 향상된 노이즈 억제
        googAutoGainControl: true, // Chrome 전용: 향상된 자동 게인 제어
        googHighpassFilter: true, // Chrome 전용: 저주파 노이즈 필터링
        googTypingNoiseDetection: true, // Chrome 전용: 타이핑 소음 감지 및 제거
      };

      this.stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { ...audioConstraints, ...chromeOptions }
      });
      
      // MediaRecorder 옵션 설정 (고품질)
      const options: MediaRecorderOptions = {
        mimeType: 'audio/webm;codecs=opus', // Opus 코덱 사용 (고품질)
        audioBitsPerSecond: 128000, // 높은 비트레이트
      };
      
      // 지원되는 MIME 타입 확인
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        mimeType = 'audio/webm';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      }
      
      // 노이즈 환경을 위한 녹음 설정 (딜레이 증가 없이)
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: mimeType,
        audioBitsPerSecond: 128000, // 기존 설정 유지 (딜레이 증가 방지)
      });
      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
          // 오디오 관련 로그 제거 (저장 관련 로그만 표시)
        }
      };

      // 응답 시작 시간 기록
      this.responseStartTime = Date.now();

      // timeslice 설정 (기존과 동일 - 딜레이 증가 없음)
      this.mediaRecorder.start(100); // 기존 설정 유지
    } catch (error: any) {
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        throw new Error('Microphone permission denied');
      }
      throw error;
    }
  }

  async stopRecording(): Promise<{
    transcript: string;
    confidence?: number;
    extracted?: any;
    audioBlob?: Blob;
    responseTime?: number;
  }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        reject(new Error('Not recording'));
        return;
      }

      // 응답 시간 계산 (stopRecording 호출 시점)
      const responseTime = this.responseStartTime 
        ? (Date.now() - this.responseStartTime) / 1000 // 초 단위
        : undefined;
      this.responseStartTime = null; // 초기화

      this.mediaRecorder.onstop = async () => {
        if (this.stream) {
          this.stream.getTracks().forEach(track => track.stop());
        }

        // 오디오 청크가 비어있으면 빈 Blob 생성 방지
        if (this.audioChunks.length === 0) {
          // 오디오 관련 로그 제거 (저장 관련 로그만 표시)
          resolve({
            transcript: '',
            confidence: 0,
            extracted: {},
            audioBlob: undefined,
            responseTime: responseTime,
          });
          return;
        }

        const totalChunkSize = this.audioChunks.reduce((sum, chunk) => sum + chunk.size, 0);
        // 오디오 관련 로그 제거 (저장 관련 로그만 표시)

        // 오디오 크기 검증: 최소 1KB 이상이어야 함 (너무 작으면 녹음 실패 가능)
        const MIN_AUDIO_SIZE = 1024; // 1KB
        if (totalChunkSize < MIN_AUDIO_SIZE) {
          // 오디오 관련 로그 제거 (저장 관련 로그만 표시)
          resolve({
            transcript: '',
            confidence: 0,
            extracted: {},
            audioBlob: undefined,
            responseTime: responseTime,
          });
          return;
        }

        const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
        // 오디오 관련 로그 제거 (저장 관련 로그만 표시)
        
        // 답변 오디오 저장 (나중에 사용) - try 블록 밖에서 선언하여 스코프 문제 해결
        const answerAudioBlob = audioBlob;
        
        // 오디오 청크 초기화 (다음 녹음을 위해)
        this.audioChunks = [];
        
        // 성능 최적화: Base64 인코딩과 동시에 준비 작업 수행
        const startTime = performance.now();
        
        // Convert to Base64 (필요한 작업이므로 병렬 처리 불가능하지만 최적화)
        let base64Audio: string;
        try {
          base64Audio = await new Promise<string>((resolveBase64, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = reader.result as string;
              const base64 = result.split(',')[1];
              // 오디오 관련 로그 제거 (저장 관련 로그만 표시)
              resolveBase64(base64);
            };
            reader.onerror = (error) => {
              // 오디오 관련 로그 제거 (저장 관련 로그만 표시)
              reject(error);
            };
            reader.readAsDataURL(audioBlob);
          });
        } catch (encodingError) {
          resolve({
            transcript: '',
            confidence: 0,
            extracted: {},
            audioBlob: answerAudioBlob,
            responseTime: responseTime,
          });
          return;
        }

        const encodingTime = performance.now() - startTime;

        try {
          // 1. Gemini Audio API로 전사 (성능 측정)
          const transcribeStartTime = performance.now();
          
          const transcribeResponse = await fetch('/api/gemini/audio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audio: base64Audio,
            }),
          });

          const transcribeTime = performance.now() - transcribeStartTime;
          
          if (!transcribeResponse.ok) {
            const errorText = await transcribeResponse.text();
            resolve({
              transcript: '',
              confidence: 0,
              extracted: {},
              audioBlob: answerAudioBlob,
              responseTime: responseTime,
            });
            return;
          }

          const transcribeData = await transcribeResponse.json();
          
          let userText = (transcribeData.text || '').trim();
          
          // "UNKNOWN"이나 빈 문자열인 경우 처리
          if (userText.toUpperCase() === 'UNKNOWN' || userText === '') {
            // 빈 전사 결과는 저장하지 않고, Gemini에게 다시 말해달라고 요청
            userText = '';
            // 저장 로직을 건너뛰기 위해 빈 문자열로 처리
          }
          
          // 부분 전사 콜백 호출 (빈 문자열이 아닌 경우만)
          if (this.partialTranscriptCallback && userText) {
            this.partialTranscriptCallback(userText, 1.0);
          }

          // 2. Gemini API로 대화 생성 (성능 측정)
          const geminiStartTime = performance.now();
          // 빈 전사 결과인 경우, Gemini에게 명확하게 전달하여 사용자에게 다시 말해달라고 요청
          const chatMessage = userText || '[No audio was detected in the recording. Please politely ask the user to speak again, making sure their microphone is working and they are speaking clearly.]';
          
          let geminiResponse: Response;
          let geminiData: any;
          
          try {
            geminiResponse = await fetch('/api/gemini/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: chatMessage,
              conversationHistory: this.conversationHistory,
              surveyTurns: this.surveyTurns,
              purpose: this.purpose,
                campaign: this.campaign,
            }),
          });

            geminiData = await geminiResponse.json();
          } catch (fetchError) {
            // 네트워크 에러나 JSON 파싱 에러
            const assistantText = 'I apologize, but I encountered an issue. Could you please repeat your answer?';
            this.conversationHistory.push(
              { role: 'user', content: userText },
              { role: 'assistant', content: assistantText }
            );
            if (this.assistantMessageCallback) {
              this.assistantMessageCallback(assistantText);
            }
            resolve({
              transcript: userText,
              confidence: 1.0,
              extracted: {},
              responseTime: responseTime,
            });
            return;
          }
          
          const geminiTime = performance.now() - geminiStartTime;
          
          if (!geminiResponse.ok || geminiData.error) {
            // Fallback to mock response (이전 방식과 동일)
            const assistantText = 'That sounds wonderful! Can you tell me more about how it made you feel?';
            this.conversationHistory.push(
              { role: 'user', content: userText },
              { role: 'assistant', content: assistantText }
            );
            if (this.assistantMessageCallback) {
              this.assistantMessageCallback(assistantText);
            }
            resolve({
              transcript: userText,
              confidence: 1.0,
              extracted: {},
              responseTime: responseTime,
            });
            return;
          }

          let assistantText = geminiData.response || '';
          
          // 빈 응답인 경우 기본 응답 사용 (다음 질문으로 넘어가도록)
          // 배포 환경에서 빈 응답이 오면 다음 질문으로 넘어가지 않을 수 있음
          if (!assistantText || assistantText.trim() === '') {
            assistantText = 'I didn\'t catch that. Could you please repeat?';
          }
          
          // assistantText가 확실히 존재하도록 보장
          if (!assistantText || assistantText.trim() === '') {
            assistantText = 'That sounds wonderful! Can you tell me more about how it made you feel?';
          }
          
          // AI 응답은 TTS Response에서 로깅되므로 여기서는 제거
          
          // 대화 히스토리 업데이트
          this.conversationHistory.push(
            { role: 'user', content: userText },
            { role: 'assistant', content: assistantText }
          );

          // 성능 측정: 총 시간 계산
          const totalTime = performance.now() - startTime;

          // 답변 저장: pendingQuestionAnswerPair에 저장된 질문 정보와 현재 답변을 저장
          // answerAudioBlob는 이미 상위 스코프(500번 줄)에서 선언됨
          
          // UNKNOWN이나 빈 전사 결과는 저장하지 않고 같은 질문 반복
          const isInvalidTranscript = userText.toUpperCase() === 'UNKNOWN' || userText.trim() === '';
          
          if (isInvalidTranscript) {
            // 저장하지 않고, turn_number도 증가시키지 않음 (같은 질문 반복)
            // pendingQuestionAnswerPair는 유지하여 다음 답변에서 사용
            // Gemini가 다시 말해달라고 요청하므로 같은 질문이 반복됨
          } else {
          // 저장할 질문 정보: pendingQuestionAnswerPair에서 가져오기
          if (!this.pendingQuestionAnswerPair) {
            // Fallback: 현재 질문 정보 사용 (첫 답변인 경우)
            // 저장 전에 turn_number 증가 (저장할 답변의 turn_number는 현재 질문의 turn_number)
            // 첫 질문은 이미 1로 설정되어 있으므로, 저장 후 다음 질문을 위해 증가
            if (this.currentTurnNumber === 0) {
              this.currentTurnNumber = 1;
            }
            
            const questionTextToSave = this.currentQuestionText;
            const questionAudioToSave = this.currentQuestionAudio;
            let surveyTurnIdToSave = this.currentSurveyTurnId;
            if (!surveyTurnIdToSave && this.surveyTurns && this.surveyTurns.length > 0) {
              // currentTurnNumber를 기준으로 survey_turn 찾기
              const turnIndex = this.currentTurnNumber - 1;
              if (turnIndex >= 0 && turnIndex < this.surveyTurns.length) {
                surveyTurnIdToSave = this.surveyTurns[turnIndex].id || null;
              } else {
                surveyTurnIdToSave = this.surveyTurns[0].id || null;
              }
            }
            // 저장할 turn_number는 현재 질문의 turn_number
            const turnNumberToSave = this.currentTurnNumber;
            
            // question_intent 가져오기 (허용된 값만 사용)
            const allowedIntents = getAllowedIntents();
            
            let questionIntentToSave: string | undefined = undefined;
            if (this.surveyTurns && this.surveyTurns.length > 0) {
              const turnIndex = turnNumberToSave - 1;
              if (turnIndex >= 0 && turnIndex < this.surveyTurns.length) {
                // survey_turns 범위 내: 정상 질문
                const surveyTurn = this.surveyTurns[turnIndex];
                const collectionIntent = (surveyTurn as any).collectionIntent;
                // 허용된 값만 사용
                if (collectionIntent && allowedIntents.includes(collectionIntent)) {
                  questionIntentToSave = collectionIntent;
                  this.lastQuestionIntent = collectionIntent;
                }
              } else {
                // survey_turns 범위를 벗어남: 꼬리질문
                // 부모 intent를 사용하여 'follow_up_${parentIntent}' 형태로 저장
                if (this.lastQuestionIntent) {
                  questionIntentToSave = `follow_up_${this.lastQuestionIntent}`;
                } else {
                  // 부모 intent가 없는 경우 (매우 드문 경우) fallback
                  questionIntentToSave = undefined;
                }
              }
            }
            
            if (questionTextToSave && this.sessionId && this.responseId && surveyTurnIdToSave) {
              this.saveTurnToSupabase(
                userText,
                answerAudioBlob,
                questionTextToSave,
                questionAudioToSave,
                surveyTurnIdToSave,
                turnNumberToSave,
                questionIntentToSave,
                responseTime // stopRecording에서 계산된 응답 시간
              )
                  .catch((error) => {
                  });
              } else {
            }
          } else {
            // pendingQuestionAnswerPair에서 질문 정보 가져오기 (null로 설정하기 전에 모든 데이터 추출)
            const { questionText, questionAudio, surveyTurnId, turnNumber, questionIntent, parentIntent } = this.pendingQuestionAnswerPair;
            
            // 저장 후 pendingQuestionAnswerPair 초기화
            this.pendingQuestionAnswerPair = null;
            
            const questionTextToSave = questionText;
            const questionAudioToSave = questionAudio;
            let surveyTurnIdToSave: string | null = surveyTurnId; // let으로 변경하여 재할당 가능하게
            const turnNumberToSave = turnNumber;
            
            // sessionId와 responseId가 없으면 저장하지 않음 (아직 설정되지 않았을 수 있음)
            if (!this.sessionId || !this.responseId) {
              return; // 저장하지 않고 종료
            }
            
            // question_intent 가져오기 (이미 추출한 값 사용)
            const questionIntentFromPair = questionIntent;
            const parentIntentFromPair = parentIntent;
            
            // question_intent는 허용된 값만 사용 (제약 조건 위반 방지)
            const allowedIntents = getAllowedIntents();
            
            let questionIntentToSave: string | undefined = undefined;
            
            // surveyTurnId는 항상 존재해야 함 (null이면 안 됨)
            if (!surveyTurnIdToSave) {
              // 마지막 코어 질문의 ID 사용 (fallback)
              if (this.lastSurveyTurnId) {
                surveyTurnIdToSave = this.lastSurveyTurnId;
            } else if (this.surveyTurns && this.surveyTurns.length > 0) {
                surveyTurnIdToSave = this.surveyTurns[0].id || null;
              }
            }
            
            // surveyTurnId가 survey_turns에 존재하는지 확인하여 코어 질문인지 판단
            const isCoreQuestion = this.surveyTurns && surveyTurnIdToSave
              ? this.surveyTurns.some(turn => turn.id === surveyTurnIdToSave)
              : false;
            
            // pendingQuestionAnswerPair에서 가져온 값 처리
            
            if (questionIntentFromPair) {
              // 이미 follow_up_ 형태인 경우 그대로 사용 (allowedIntents 체크 불필요)
              if (questionIntentFromPair.startsWith('follow_up_')) {
                questionIntentToSave = questionIntentFromPair;
              } else if (allowedIntents.includes(questionIntentFromPair)) {
                // 코어 질문인 경우에만 사용
                if (isCoreQuestion) {
                  questionIntentToSave = questionIntentFromPair;
                  this.lastQuestionIntent = questionIntentFromPair;
                  if (surveyTurnIdToSave) {
                    this.lastSurveyTurnId = surveyTurnIdToSave;
                  }
                } else {
                  // 팔로업인데 코어 intent가 온 경우, follow_up_ 형태로 변환
                  const parentIntent = parentIntentFromPair || this.lastQuestionIntent;
                  
                  if (parentIntent) {
                    questionIntentToSave = `follow_up_${parentIntent}`;
                  } else {
                  }
                }
              } else {
                // 허용되지 않은 intent인 경우 로그만 남기고 다음 로직으로
              }
            } else {
            }
            
            // questionIntentToSave가 아직 설정되지 않았으면 survey_turns에서 가져오기
            if (!questionIntentToSave) {
              
              if (this.surveyTurns && this.surveyTurns.length > 0 && surveyTurnIdToSave) {
                if (isCoreQuestion) {
                  // 코어 질문: survey_turns에 존재하는 질문
                  const surveyTurn = this.surveyTurns.find(turn => turn.id === surveyTurnIdToSave);
                  if (surveyTurn) {
                const collectionIntent = (surveyTurn as any).collectionIntent;
                    
                // 허용된 값만 사용
                if (collectionIntent && allowedIntents.includes(collectionIntent)) {
                  questionIntentToSave = collectionIntent;
                      this.lastQuestionIntent = collectionIntent;
                      this.lastSurveyTurnId = surveyTurnIdToSave;
                    } else {
                    }
                  } else {
                  }
                } else {
                  // 팔로업 질문: survey_turns에 존재하지 않지만 surveyTurnId는 부모 질문의 것
                  // 부모 intent를 사용하여 'follow_up_${parentIntent}' 형태로 저장
                  const parentIntent = parentIntentFromPair || this.lastQuestionIntent;
                  
                  if (parentIntent) {
                    questionIntentToSave = `follow_up_${parentIntent}`;
                  } else {
                    // 부모 intent가 없는 경우 (매우 드문 경우) fallback
                    questionIntentToSave = undefined;
                  }
                }
              } else {
                // surveyTurns가 없거나 surveyTurnIdToSave가 null인 경우
              }
            }
            
            // 최종 확인: questionIntentToSave가 설정되었는지 확인
            if (!questionIntentToSave) {
            } else {
            }
            
              if (questionTextToSave && surveyTurnIdToSave && this.sessionId && this.responseId) {
              this.saveTurnToSupabase(
                userText,
                answerAudioBlob,
                questionTextToSave,
                questionAudioToSave,
                surveyTurnIdToSave,
                turnNumberToSave,
                questionIntentToSave,
                responseTime // stopRecording에서 계산된 응답 시간
              )
                .catch((error) => {
                });
              
              // 저장 후 turn_number 증가 (다음 질문을 위해)
              // 유효한 답변이 저장되었으므로 다음 질문으로 진행
              const isInvalidTranscript = userText.toUpperCase() === 'UNKNOWN' || userText.trim() === '';
              if (!isInvalidTranscript) {
                this.currentTurnNumber = turnNumberToSave + 1;
              }
              }
            }
          }

          // Assistant 메시지 콜백 호출 (오디오 포함) - 즉시 호출하여 TTS 시작
          if (this.assistantMessageCallback && assistantText) {
            // UNKNOWN이나 빈 전사 결과인 경우 turn_number 증가하지 않음 (같은 질문 반복)
            const isInvalidTranscript = userText.toUpperCase() === 'UNKNOWN' || userText.trim() === '';
            
            if (!isInvalidTranscript) {
              // 유효한 답변이 들어왔을 때만 새 질문으로 진행
            // 새 질문 정보 업데이트
            this.currentQuestionText = assistantText;
            // currentTurnNumber는 이미 저장 시점에 증가했으므로 여기서는 증가하지 않음
            } else {
              // UNKNOWN인 경우: 같은 질문 유지 (turn_number 증가하지 않음)
              // assistantText는 "다시 말해달라"는 요청이므로 currentQuestionText는 유지
            }
            
            // UNKNOWN이 아닌 경우에만 새 질문으로 진행하므로 survey_turn_id 업데이트
            if (!isInvalidTranscript) {
            // 현재 질문이 코어 질문인지 팔로업 질문인지 판단
            // 전략 1: 질문 텍스트 포함 여부 확인
            // 전략 2: 질문 순서 기반 추적 (Gemini가 질문을 재구성해도 순서는 유지됨)
            let newSurveyTurnId: string | null = null;
            let newQuestionIntent: string | undefined = undefined;
            let matchedTurn: SurveyTurn | null = null;
            let matchedByText = false;
            
            // assistantText를 정규화 (공백 정리, 소문자 변환)
            const normalizedAssistantText = assistantText.trim().toLowerCase().replace(/\s+/g, ' ');
            
            // 전략 1: survey_turns에서 질문 텍스트 포함 여부 확인
            
            if (this.surveyTurns && this.surveyTurns.length > 0) {
              matchedTurn = this.surveyTurns.find(turn => {
                const turnText = (turn.text || '').trim();
                if (!turnText) return false;
                
                // survey_turns의 question_text를 정규화
                const normalizedTurnText = turnText.toLowerCase().replace(/\s+/g, ' ');
                
                // assistantText가 turnText를 포함하는지 확인 (또는 turnText가 assistantText를 포함하는지)
                // 양방향 포함 체크: Gemini가 질문을 확장하거나 축약할 수 있음
                const textMatch = normalizedAssistantText.includes(normalizedTurnText) || 
                                  normalizedTurnText.includes(normalizedAssistantText) ||
                                  // 핵심 키워드 매칭 (최소 15자 이상 일치)
                                  (normalizedTurnText.length >= 15 && 
                                   normalizedAssistantText.length >= 15 &&
                                   (normalizedAssistantText.includes(normalizedTurnText.substring(0, Math.min(40, normalizedTurnText.length))) ||
                                    normalizedTurnText.includes(normalizedAssistantText.substring(0, Math.min(40, normalizedAssistantText.length)))));
                
                if (textMatch) {
                }
                return textMatch;
              }) || null;
              
              if (matchedTurn) {
                matchedByText = true;
            } else {
              }
            }
            
            // 전략 2: 텍스트 매칭이 실패했고, 아직 처리되지 않은 코어 질문이 있으면 순서 기반으로 매칭
            // 모든 미처리 코어 질문과 비교하여 가장 유사한 것을 찾음
            if (!matchedTurn && this.surveyTurns && this.surveyTurns.length > 0) {
              const startIndex = this.processedCoreQuestionIndex + 1;
              const endIndex = this.surveyTurns.length;
              
              let bestMatch: { turn: SurveyTurn; index: number; score: number } | null = null;
              
              // 처리되지 않은 모든 코어 질문과 비교
              for (let i = startIndex; i < endIndex; i++) {
                const candidateTurn = this.surveyTurns[i];
                const candidateText = (candidateTurn.text || '').trim().toLowerCase();
                
                // 개인정보 질문의 경우 특별 처리: 핵심 키워드로 매칭
                const isPersonalInfo = candidateTurn.collectionIntent?.startsWith('personal_info_') || false;
                
                if (isPersonalInfo) {
                  // 개인정보 질문: 핵심 키워드로 매칭
                  const personalInfoKeywords: Record<string, string[]> = {
                    'personal_info_skin_type': ['skin', 'type'],
                    'personal_info_skin_concerns': ['skin', 'concerns', 'worries', 'problems'],
                    'personal_info_age': ['old', 'age', 'years'],
                    'personal_info_gender': ['gender', 'male', 'female', 'identify'],
                    'personal_info_location': ['state', 'location', 'where', 'region', 'city', 'live'],
                  };
                  
                  const keywords = personalInfoKeywords[candidateTurn.collectionIntent || ''] || [];
                  const hasKeyword = keywords.some(kw => 
                    normalizedAssistantText.includes(kw) || candidateText.includes(kw)
                  );
                  
                  if (hasKeyword) {
                    const matchScore = 0.8; // 개인정보 질문은 높은 점수 부여
                    if (!bestMatch || matchScore > bestMatch.score) {
                      bestMatch = { turn: candidateTurn, index: i, score: matchScore };
                    }
                  }
                } else {
                  // 일반 질문: 키워드 기반 매칭 시도 (질문의 핵심 키워드 추출)
                  // 일반적인 단어 제외 (what, your, are, is, the, a, an, etc.)
                  const commonWords = new Set(['what', 'your', 'are', 'is', 'the', 'a', 'an', 'this', 'that', 'you', 'it', 'to', 'for', 'with', 'from', 'about', 'how', 'when', 'where', 'why', 'which', 'who']);
                  
                  const candidateKeywords = candidateText.split(/\s+/)
                    .filter((w: string) => w.length > 3 && !commonWords.has(w.replace(/[?!.,]/g, ''))); // 3자 이상이고 일반 단어가 아닌 것만
                  const assistantKeywords = normalizedAssistantText.split(/\s+/)
                    .filter((w: string) => w.length > 3 && !commonWords.has(w.replace(/[?!.,]/g, '')));
                  
                  // 핵심 키워드 매칭 개수 계산
                  const matchingKeywords = candidateKeywords.filter((kw: string) => 
                    assistantKeywords.some((akw: string) => akw.includes(kw) || kw.includes(akw))
                  );
                  
                  // 매칭 점수 계산: 매칭된 키워드 비율
                  const matchScore = candidateKeywords.length > 0 
                    ? matchingKeywords.length / candidateKeywords.length 
                    : 0;
                  
                  
                  // 최소 2개 키워드 매칭 필요 (짧은 질문의 경우 1개)
                  if (matchingKeywords.length >= 2 || (candidateKeywords.length <= 2 && matchingKeywords.length >= 1)) {
                    // 더 높은 점수를 가진 매칭을 선택
                    if (!bestMatch || matchScore > bestMatch.score) {
                      bestMatch = { turn: candidateTurn, index: i, score: matchScore };
                    }
                  }
                }
              }
              
              if (bestMatch) {
                matchedTurn = bestMatch.turn;
                matchedByText = false;
              } else {
              }
            }
            
            if (matchedTurn) {
              // 코어 질문: survey_turns의 question_text가 생성된 질문에 포함되거나 순서 기반 매칭
              newSurveyTurnId = matchedTurn.id || null;
              
              // 새 질문의 question_intent 가져오기
              const collectionIntent = matchedTurn.collectionIntent;
              const allowedIntents = getAllowedIntents();
              
              
              if (collectionIntent && allowedIntents.includes(collectionIntent)) {
                newQuestionIntent = collectionIntent;
                this.lastQuestionIntent = collectionIntent;
                // 처리된 코어 질문 인덱스 업데이트
                const matchedIndex = this.surveyTurns?.findIndex(t => t.id === matchedTurn!.id) ?? -1;
                if (matchedIndex >= 0) {
                  this.processedCoreQuestionIndex = matchedIndex;
                }
              } else {
              }
            } else {
              // 팔로업 질문: survey_turns의 어떤 question_text도 생성된 질문에 포함되지 않음
              // 부모 intent를 사용하여 'follow_up_${parentIntent}' 형태로 저장
              
              if (this.lastQuestionIntent) {
                newQuestionIntent = `follow_up_${this.lastQuestionIntent}`;
              } else {
                // 부모 intent가 없는 경우 (매우 드문 경우) fallback
                newQuestionIntent = undefined;
              }
            }
              
              // 새 질문으로 survey_turn_id 업데이트
              if (newSurveyTurnId) {
                // 코어 질문인 경우
                this.currentSurveyTurnId = newSurveyTurnId;
                this.lastSurveyTurnId = newSurveyTurnId; // 마지막 코어 질문 ID 업데이트
              } else {
                // 팔로업 질문인 경우 currentSurveyTurnId를 null로 설정
                // (부모 질문의 ID는 lastSurveyTurnId에 있음)
                this.currentSurveyTurnId = null;
                // lastSurveyTurnId는 유지 (팔로업 질문이 부모 질문의 ID를 사용하도록)
              }
              
              // 새 질문으로 pendingQuestionAnswerPair 업데이트 (다음 답변을 위해)
              // 꼬리질문인지 확인 (survey_turns 범위를 벗어났는지)
              const isFollowup = !newSurveyTurnId || (this.surveyTurns && this.currentTurnNumber > this.surveyTurns.length);
              
              // surveyTurnId 결정: 코어 질문이면 newSurveyTurnId, 팔로업이면 lastSurveyTurnId 사용
              const surveyTurnIdForPair = newSurveyTurnId || (isFollowup && this.lastSurveyTurnId ? this.lastSurveyTurnId : null);
              
              // 새 질문이 생성되었으므로 pendingQuestionAnswerPair를 새 질문 정보로 업데이트
              this.pendingQuestionAnswerPair = {
                questionText: assistantText, // 새 질문 텍스트
                questionAudio: null, // 나중에 TTS 오디오로 업데이트됨
                surveyTurnId: surveyTurnIdForPair, // 코어 질문이면 newSurveyTurnId, 팔로업이면 lastSurveyTurnId
                turnNumber: this.currentTurnNumber, // 이미 증가된 turn_number (다음 답변 저장 시 사용)
                questionIntent: newQuestionIntent,
                parentIntent: isFollowup ? this.lastQuestionIntent : undefined, // 꼬리질문인 경우 부모 intent
              };
              
            } else {
              // UNKNOWN인 경우: currentSurveyTurnId와 pendingQuestionAnswerPair 유지
              // (같은 질문이 반복되므로)
            }
            
            // Gemini 오디오가 있으면 저장 (백그라운드로 처리하여 TTS 시작 지연 없음)
            if (geminiData.audio) {
              // Base64를 Blob으로 변환 (백그라운드)
              fetch(`data:${geminiData.audioMimeType || 'audio/mpeg'};base64,${geminiData.audio}`)
                .then(res => res.blob())
                .then(blob => {
                  if (!isInvalidTranscript) {
                    // 유효한 답변이 들어왔을 때만 새 질문 오디오로 업데이트
                  this.currentQuestionAudio = blob;
                    // pendingQuestionAnswerPair도 업데이트 (새 질문이므로)
                    if (this.pendingQuestionAnswerPair) {
                      this.pendingQuestionAnswerPair.questionAudio = blob;
                    }
                  } else {
                    // UNKNOWN인 경우: "다시 말해달라"는 요청이므로 오디오는 업데이트하지 않음
                    // pendingQuestionAnswerPair의 오디오는 유지 (원래 질문의 오디오)
                    // 오디오 관련 로그 제거 (저장 관련 로그만 표시)
                  }
                })
                .catch(() => {});
            } else if (!isInvalidTranscript) {
              // 유효한 답변이 들어왔을 때만 새 질문 오디오 초기화
              this.currentQuestionAudio = null;
            }
            
            // 즉시 콜백 호출하여 TTS 시작 (오디오 변환을 기다리지 않음)
            // 배포 환경에서 이 콜백이 호출되지 않으면 다음 질문으로 넘어가지 않음
            if (this.assistantMessageCallback) {
              try {
                this.assistantMessageCallback(
                  assistantText,
                  geminiData.audio,
                  geminiData.audioMimeType
                );
              } catch (callbackError) {
                // 콜백 호출 실패 시에도 Promise는 resolve하여 다음 단계로 진행
                // 에러는 무시하고 계속 진행
              }
            }
          } else {
            // assistantText가 없거나 콜백이 없는 경우에도 fallback 응답 전송
            // 배포 환경에서 콜백이 호출되지 않으면 다음 질문으로 넘어가지 않음
            const fallbackText = assistantText || 'That sounds great! Can you tell me more?';
            if (this.assistantMessageCallback) {
              try {
                this.assistantMessageCallback(fallbackText);
              } catch (callbackError) {
                // 에러는 무시
              }
            }
          }

          resolve({
            transcript: userText,
            confidence: 1.0,
            extracted: {},
            audioBlob: answerAudioBlob,
            responseTime: responseTime,
          });
        } catch (error) {
          // Fallback to mock (이전 방식과 동일)
          resolve({
            transcript: 'I really love the texture and how it feels on my skin. My skin feels smoother and more hydrated after using it.',
            confidence: 0.92,
            extracted: {},
            responseTime: undefined,
          });
        }
      };

      this.mediaRecorder.stop();
    });
  }
  
  // 백그라운드로 질문-답변 쌍 저장
  private async saveTurnToSupabase(
    answerText: string,
    answerAudio: Blob | null,
    questionText: string,
    questionAudio: Blob | null,
    surveyTurnId?: string | null,
    turnNumber?: number,
    questionIntent?: string,
    responseTime?: number // 응답 시간 (초)
  ): Promise<void> {
    // 필수 값 검증
    if (!this.sessionId || !this.responseId) {
      return;
    }
    
    const turnId = surveyTurnId || this.currentSurveyTurnId;
    const turnNum = turnNumber || this.currentTurnNumber;
    
    if (!turnNum || !turnId || !questionText || !answerText) {
      return;
    }
    
    // answerText가 UNKNOWN이거나 빈 문자열이면 저장하지 않음
    if (answerText.toUpperCase() === 'UNKNOWN' || answerText.trim() === '') {
      return;
    }

    // question_intent는 허용된 값만 저장 (제약 조건 위반 방지)
    const allowedIntents = getAllowedIntents();
    
    // questionIntent가 허용된 값 목록에 있으면 사용, 없으면 null (꼬리질문인 경우)
    const validQuestionIntent = questionIntent && allowedIntents.includes(questionIntent) 
      ? questionIntent 
      : null;
    
    // personal_info intent가 제약 조건 위반으로 실패할 수 있으므로, 
    // 배포 환경에 마이그레이션이 적용되지 않은 경우를 대비해 null로 처리
    // TODO: 배포 환경에 마이그레이션 020_add_personal_info_intents.sql 적용 필요
    if (questionIntent && questionIntent.startsWith('personal_info_') && !validQuestionIntent) {
    }
    
    // 꼬리질문인 경우 question_intent는 null로 저장
    
    const formData = new FormData();
    formData.append('session_id', this.sessionId);
    formData.append('response_id', this.responseId);
    formData.append('survey_turn_id', turnId);
    formData.append('turn_number', turnNum.toString());
    formData.append('question_text', questionText);
    formData.append('answer_text', answerText);
    // question_intent는 null이어도 명시적으로 전송하지 않음 (API에서 null로 처리)
    // 꼬리질문인 경우 question_intent가 없어도 저장 가능하도록 허용
    if (validQuestionIntent) {
      formData.append('question_intent', validQuestionIntent);
    }
    // validQuestionIntent가 null이면 formData에 추가하지 않음 (API에서 null로 처리됨)
    // confidence에 응답 시간 저장 (초 단위, NUMERIC(5, 2) 타입이므로 최대 999.99까지만 저장 가능)
    // responseTime이 없거나 0이면 기본값 1.0 사용
    const confidenceValue = responseTime && responseTime > 0 
      ? Math.min(999.99, Math.max(0.01, responseTime)) // 최소 0.01, 최대 999.99
      : 1.0;
    formData.append('confidence', confidenceValue.toFixed(2)); // 소수점 2자리까지
    
    if (questionAudio) {
      formData.append('question_audio', questionAudio, `question_${turnNum}.webm`);
    }
    
    if (answerAudio) {
      formData.append('answer_audio', answerAudio, `answer_${turnNum}.webm`);
    }

    try {
      const response = await fetch('/api/log/save-turn', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        return;
      }

      const result = await response.json();
    } catch (error) {
    }
  }

  onPartialTranscript(callback: (text: string, confidence?: number) => void): void {
    this.partialTranscriptCallback = callback;
  }

  onConnectionState(callback: (connected: boolean) => void): void {
    this.connectionStateCallback = callback;
  }

  onAssistantMessage(callback: (text: string, audio?: string, audioMimeType?: string) => void): void {
    this.assistantMessageCallback = callback;
  }

  setQuestionAudio(turnNumber: number, audioBlob: Blob): void {
    // TTS 출력 시점에 질문-답변 쌍 생성 (답변이 들어오면 이 정보를 사용)
    // 이 시점이 TTS 출력 시점이므로 여기서 질문 정보를 저장하는 것이 가장 정확함
    this.currentQuestionAudio = audioBlob;
    
    // currentTurnNumber를 우선 사용 (가장 정확한 값)
    // currentTurnNumber는 새 질문이 생성될 때마다 증가하므로 항상 최신 값
    // 만약 currentTurnNumber가 0이면 (초기화 전) turnNumber 파라미터 사용
    const actualTurnNumber = this.currentTurnNumber > 0 ? this.currentTurnNumber : (turnNumber > 0 ? turnNumber : 1);
    
    // currentTurnNumber가 0이면 업데이트 (동기화)
    if (this.currentTurnNumber === 0 && turnNumber > 0) {
      this.currentTurnNumber = turnNumber;
    }
    
    // survey_turn_id 찾기 (현재 질문에 해당하는 ID)
    // currentSurveyTurnId가 설정되어 있으면 그것을 사용 (코어 질문)
    // null이면 팔로업 질문이므로 lastSurveyTurnId 사용 (부모 질문의 ID)
    let surveyTurnIdForPair: string | null = null;
    let isCoreQuestion = false;
    
    if (this.currentSurveyTurnId) {
      // currentSurveyTurnId가 있으면 코어 질문
      surveyTurnIdForPair = this.currentSurveyTurnId;
      isCoreQuestion = true;
    } else if (this.lastSurveyTurnId) {
      // currentSurveyTurnId가 null이면 팔로업 질문 - 부모 질문의 ID 사용
      surveyTurnIdForPair = this.lastSurveyTurnId;
      isCoreQuestion = false;
      } else {
      // 둘 다 없으면 첫 질문 전이거나 초기화 전 - 첫 번째 survey_turn 사용
      if (this.surveyTurns && this.surveyTurns.length > 0) {
          surveyTurnIdForPair = this.surveyTurns[0].id || null;
        isCoreQuestion = true;
      }
    }
    
    // 허용된 intent 값 목록
    const allowedIntents = getAllowedIntents();
    
    // question_intent 가져오기 (허용된 값만 사용)
    let questionIntentForPair: string | undefined = undefined;
    let parentIntentForPair: string | undefined = undefined;
    
    if (this.surveyTurns && this.surveyTurns.length > 0 && surveyTurnIdForPair) {
      if (isCoreQuestion) {
        // 코어 질문: survey_turns에 존재하는 질문
        const surveyTurn = this.surveyTurns.find(turn => turn.id === surveyTurnIdForPair);
        if (surveyTurn) {
        const collectionIntent = (surveyTurn as any).collectionIntent;
        // 허용된 값만 사용
        if (collectionIntent && allowedIntents.includes(collectionIntent)) {
          questionIntentForPair = collectionIntent;
            this.lastQuestionIntent = collectionIntent;
            this.lastSurveyTurnId = surveyTurnIdForPair; // 코어 질문이므로 업데이트
          } else {
          }
        } else {
        }
      } else {
        // 팔로업 질문: 부모 질문의 surveyTurnId를 사용하지만 question_intent는 follow_up_ 형태
        parentIntentForPair = this.lastQuestionIntent;
        if (parentIntentForPair) {
          questionIntentForPair = `follow_up_${parentIntentForPair}`;
        } else {
          // 부모 intent가 없는 경우 (매우 드문 경우) - 마지막 코어 질문의 intent 사용
          if (this.lastQuestionIntent) {
            questionIntentForPair = `follow_up_${this.lastQuestionIntent}`;
          } else {
            questionIntentForPair = undefined;
          }
        }
      }
    } else {
    }
    
    // TTS 출력 시점에 질문-답변 쌍 생성 (답변이 들어오면 이 정보를 사용)
    this.pendingQuestionAnswerPair = {
      questionText: this.currentQuestionText,
      questionAudio: audioBlob,
      surveyTurnId: surveyTurnIdForPair,
      turnNumber: actualTurnNumber, // 항상 정확한 turnNumber 사용
      questionIntent: questionIntentForPair, // 허용된 값만 저장
      parentIntent: parentIntentForPair, // 꼬리질문인 경우 부모 intent
    };
  }
}

/**
 * Mock adapter for local development (without TTS)
 */
export class MockRealtimeAdapter implements RealtimeAdapter {
  private partialTranscriptCallback?: (text: string, confidence?: number) => void;
  private connectionStateCallback?: (connected: boolean) => void;
  private assistantMessageCallback?: (text: string, audio?: string, audioMimeType?: string) => void;
  private isConnected = true;
  private recordingInterval?: NodeJS.Timeout;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private responseStartTime: number | null = null;

  async connect(): Promise<void> {
    this.isConnected = true;
    this.connectionStateCallback?.(true);
    
    // Simulate Realtime API automatically starting to ask the first question
    setTimeout(() => {
      if (this.assistantMessageCallback && typeof this.assistantMessageCallback === 'function') {
        this.assistantMessageCallback('Tell me about your first experience with our Moisturizing Cream. How did it make you feel?');
      } else {
        setTimeout(() => {
          if (this.assistantMessageCallback && typeof this.assistantMessageCallback === 'function') {
            this.assistantMessageCallback('Tell me about your first experience with our Moisturizing Cream. How did it make you feel?');
          }
        }, 500);
      }
    }, 1500);
  }

  disconnect(): void {
    this.isConnected = false;
    this.connectionStateCallback?.(false);
    if (this.recordingInterval) {
      clearInterval(this.recordingInterval);
    }
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }
  }

  async startRecording(): Promise<void> {
    if (!this.isConnected) {
      throw new Error('Not connected');
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(this.stream);
      this.audioChunks = [];

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.start();
      // 응답 시작 시간 기록
      this.responseStartTime = Date.now();

      // Simulate partial transcripts
      const mockTranscripts = [
        'I really love',
        'I really love the texture',
        'I really love the texture and how',
        'I really love the texture and how it feels',
      ];

      let index = 0;
      this.recordingInterval = setInterval(() => {
        if (index < mockTranscripts.length && this.partialTranscriptCallback) {
          this.partialTranscriptCallback(mockTranscripts[index], 0.85);
          index++;
        }
      }, 500);
    } catch (error: any) {
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        throw new Error('Microphone permission denied');
      }
      throw error;
    }
  }

  async stopRecording(): Promise<{
    transcript: string;
    confidence?: number;
    extracted?: any;
    audioBlob?: Blob;
    responseTime?: number;
  }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        reject(new Error('Not recording'));
        return;
      }

      // 응답 시간 계산
      const responseTime = this.responseStartTime 
        ? (Date.now() - this.responseStartTime) / 1000
        : undefined;
      this.responseStartTime = null;

      this.mediaRecorder.onstop = async () => {
        if (this.recordingInterval) {
          clearInterval(this.recordingInterval);
          this.recordingInterval = undefined;
        }

        if (this.stream) {
          this.stream.getTracks().forEach(track => track.stop());
        }

        const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
        
        // Convert to Base64 and send to API
        const base64Audio = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const result = reader.result as string;
            resolve(result.split(',')[1]);
          };
          reader.onerror = reject;
          reader.readAsDataURL(audioBlob);
        });

        try {
          // OpenAI Whisper API로 전사
          const openaiApiKey = process.env.OPENAI_API_KEY;
          
          if (!openaiApiKey) {
            resolve({
              transcript: 'I really love the texture and how it feels on my skin. My skin feels smoother and more hydrated after using it.',
              confidence: 0.92,
              extracted: {},
              responseTime: responseTime,
            });
            return;
          }

          // OpenAI Whisper API 호출
          const formData = new FormData();
          const audioFile = new File([audioBlob], 'audio.webm', { type: 'audio/webm' });
          formData.append('file', audioFile);
          formData.append('model', 'whisper-1');
          formData.append('language', 'en');

          const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${openaiApiKey}`,
            },
            body: formData,
          });

          if (!response.ok) {
            const errorText = await response.text();
            // Fallback to mock transcript
            resolve({
              transcript: 'I really love the texture and how it feels on my skin. My skin feels smoother and more hydrated after using it.',
              confidence: 0.92,
              extracted: {},
              responseTime: responseTime,
            });
            return;
          }

          const data = await response.json();
          resolve({
            transcript: data.text || '',
            confidence: 1.0,
            extracted: {},
            responseTime: responseTime,
          });
        } catch (error) {
          // Fallback to mock transcript
          resolve({
            transcript: 'I really love the texture and how it feels on my skin. My skin feels smoother and more hydrated after using it.',
            confidence: 0.92,
            extracted: {},
            responseTime: undefined,
          });
        }
      };

      this.mediaRecorder.stop();
    });
  }

  onPartialTranscript(callback: (text: string, confidence?: number) => void): void {
    this.partialTranscriptCallback = callback;
  }

  onConnectionState(callback: (connected: boolean) => void): void {
    this.connectionStateCallback = callback;
  }

  onAssistantMessage(callback: (text: string) => void): void {
    this.assistantMessageCallback = callback;
  }
}
