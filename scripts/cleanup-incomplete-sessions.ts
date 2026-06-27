/**
 * 완료되지 않은 세션 데이터 정리 스크립트
 * 
 * 이 스크립트는 다음을 삭제합니다:
 * 1. summary_recommendations가 null인 세션 (완료되지 않은 세션)
 * 2. 관련된 responses 데이터
 * 3. 관련된 response_turns 데이터
 * 4. 관련된 session_analytics 데이터
 * 5. Supabase Storage의 관련 오디오 파일들
 * 
 * 실행: npx tsx scripts/cleanup-incomplete-sessions.ts [--dry-run] [--days=7]
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { join } from 'path';

// 환경 변수 로드
dotenv.config({ path: join(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase environment variables');
  console.error('Required: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

interface CleanupStats {
  sessionsDeleted: number;
  responsesDeleted: number;
  responseTurnsDeleted: number;
  sessionAnalyticsDeleted: number;
  audioFilesDeleted: number;
  errors: string[];
}

/**
 * URL에서 파일 경로 추출
 */
function extractFilePathFromUrl(url: string): string | null {
  try {
    // Supabase Storage URL 형식: https://...supabase.co/storage/v1/object/sign/responses/{path}?token=...
    const match = url.match(/\/responses\/([^?]+)/);
    if (match && match[1]) {
      return decodeURIComponent(match[1]);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Supabase Storage에서 오디오 파일 삭제
 */
async function deleteAudioFiles(
  sessionId: string,
  audioUrls: string[],
  bucketName: string = 'responses'
): Promise<number> {
  try {
    const filesToDelete: string[] = [];
    
    // 1. URL에서 경로 추출
    audioUrls.forEach(url => {
      if (url) {
        const path = extractFilePathFromUrl(url);
        if (path) {
          filesToDelete.push(path);
        }
      }
    });

    // 2. 세션 ID로 시작하는 모든 파일 찾기 (폴더 구조)
    const { data: files, error: listError } = await supabase.storage
      .from(bucketName)
      .list(sessionId, {
        limit: 1000,
        sortBy: { column: 'name', order: 'asc' },
      });

    if (!listError && files && files.length > 0) {
      // 폴더 내 모든 파일 추가
      files.forEach(file => {
        const fullPath = `${sessionId}/${file.name}`;
        if (!filesToDelete.includes(fullPath)) {
          filesToDelete.push(fullPath);
        }
      });
    }

    if (filesToDelete.length === 0) {
      return 0;
    }

    // 3. 모든 파일 삭제
    const { error: deleteError } = await supabase.storage
      .from(bucketName)
      .remove(filesToDelete);

    if (deleteError) {
      console.error(`  ⚠️  Error deleting files:`, deleteError.message);
      return 0;
    }

    return filesToDelete.length;
  } catch (error) {
    console.error(`  ⚠️  Error deleting audio files for session ${sessionId}:`, error);
    return 0;
  }
}

/**
 * 완료되지 않은 세션 정리
 */
async function cleanupIncompleteSessions(
  dryRun: boolean = false,
  daysOld: number = 7
): Promise<CleanupStats> {
  const stats: CleanupStats = {
    sessionsDeleted: 0,
    responsesDeleted: 0,
    responseTurnsDeleted: 0,
    sessionAnalyticsDeleted: 0,
    audioFilesDeleted: 0,
    errors: [],
  };

  try {
    console.log(`🔍 Finding incomplete sessions (older than ${daysOld} days)...\n`);

    // 완료되지 않은 세션 찾기 (summary_recommendations가 null이고 지정된 일수 이상 오래된 것)
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const { data: incompleteSessions, error: sessionsError } = await supabase
      .from('sessions')
      .select('id, session_id, created_at, summary_recommendations')
      .is('summary_recommendations', null)
      .lt('created_at', cutoffDate.toISOString())
      .order('created_at', { ascending: true });

    if (sessionsError) {
      throw new Error(`Failed to fetch incomplete sessions: ${sessionsError.message}`);
    }

    if (!incompleteSessions || incompleteSessions.length === 0) {
      console.log('✅ No incomplete sessions found to clean up.');
      return stats;
    }

    console.log(`📊 Found ${incompleteSessions.length} incomplete session(s) to clean up.\n`);

    if (dryRun) {
      console.log('🔍 DRY RUN MODE - No data will be deleted\n');
      console.log('Sessions that would be deleted:');
      incompleteSessions.forEach((session, idx) => {
        console.log(`  ${idx + 1}. Session ID: ${session.session_id}, Created: ${session.created_at}`);
      });
      return stats;
    }

    // 각 세션에 대해 정리 작업 수행
    for (const session of incompleteSessions) {
      try {
        console.log(`\n🗑️  Cleaning up session: ${session.session_id}`);

        // 1. 관련된 response_turns 찾기 및 오디오 URL 수집
        const { data: responses, error: responsesError } = await supabase
          .from('responses')
          .select('id, session_id, audio_url')
          .eq('session_id', session.session_id);

        if (responsesError) {
          console.error(`  ⚠️  Error fetching responses: ${responsesError.message}`);
          stats.errors.push(`Session ${session.session_id}: ${responsesError.message}`);
          continue;
        }

        // 오디오 URL 수집
        const audioUrls: string[] = [];
        if (responses && responses.length > 0) {
          const responseIds = responses.map(r => r.id);
          
          // responses의 audio_url 수집
          responses.forEach(r => {
            if (r.audio_url) audioUrls.push(r.audio_url);
          });

          // response_turns의 오디오 URL 수집
          const { data: turns, error: turnsFetchError } = await supabase
            .from('response_turns')
            .select('question_audio_url, answer_audio_url')
            .in('response_id', responseIds);

          if (!turnsFetchError && turns) {
            turns.forEach(turn => {
              if (turn.question_audio_url) audioUrls.push(turn.question_audio_url);
              if (turn.answer_audio_url) audioUrls.push(turn.answer_audio_url);
            });
          }

          // response_turns 삭제
          const { error: turnsError } = await supabase
            .from('response_turns')
            .delete()
            .in('response_id', responseIds);

          if (turnsError) {
            console.error(`  ⚠️  Error deleting response_turns: ${turnsError.message}`);
            stats.errors.push(`Session ${session.session_id}: ${turnsError.message}`);
          } else {
            const turnsCount = turns?.length || 0;
            stats.responseTurnsDeleted += turnsCount;
            console.log(`  ✅ Deleted ${turnsCount} response_turn(s)`);
          }

          // responses 삭제
          const { error: responsesDeleteError } = await supabase
            .from('responses')
            .delete()
            .in('id', responseIds);

          if (responsesDeleteError) {
            console.error(`  ⚠️  Error deleting responses: ${responsesDeleteError.message}`);
            stats.errors.push(`Session ${session.session_id}: ${responsesDeleteError.message}`);
          } else {
            stats.responsesDeleted += responses.length;
            console.log(`  ✅ Deleted ${responses.length} response(s)`);
          }
        }

        // 2. session_analytics 삭제
        const { error: analyticsError } = await supabase
          .from('session_analytics')
          .delete()
          .eq('session_id', session.session_id);

        if (analyticsError) {
          console.error(`  ⚠️  Error deleting session_analytics: ${analyticsError.message}`);
          stats.errors.push(`Session ${session.session_id}: ${analyticsError.message}`);
        } else {
          stats.sessionAnalyticsDeleted += 1;
          console.log(`  ✅ Deleted session_analytics`);
        }

        // 3. Supabase Storage의 오디오 파일 삭제
        const audioFilesCount = await deleteAudioFiles(session.session_id, audioUrls);
        if (audioFilesCount > 0) {
          stats.audioFilesDeleted += audioFilesCount;
          console.log(`  ✅ Deleted ${audioFilesCount} audio file(s) from storage`);
        }

        // 4. sessions 삭제 (마지막에 삭제 - 외래 키 제약 때문)
        const { error: sessionDeleteError } = await supabase
          .from('sessions')
          .delete()
          .eq('id', session.id);

        if (sessionDeleteError) {
          console.error(`  ⚠️  Error deleting session: ${sessionDeleteError.message}`);
          stats.errors.push(`Session ${session.session_id}: ${sessionDeleteError.message}`);
        } else {
          stats.sessionsDeleted += 1;
          console.log(`  ✅ Deleted session`);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        console.error(`  ❌ Error cleaning up session ${session.session_id}:`, errorMessage);
        stats.errors.push(`Session ${session.session_id}: ${errorMessage}`);
      }
    }

    return stats;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('❌ Fatal error:', errorMessage);
    stats.errors.push(`Fatal: ${errorMessage}`);
    return stats;
  }
}

/**
 * 메인 함수
 */
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const daysArg = args.find(arg => arg.startsWith('--days='));
  const daysOld = daysArg ? parseInt(daysArg.split('=')[1], 10) : 7;

  if (isNaN(daysOld) || daysOld < 0) {
    console.error('❌ Invalid --days argument. Must be a positive number.');
    process.exit(1);
  }

  console.log('🧹 Cleanup Incomplete Sessions Script');
  console.log('=' .repeat(50));
  console.log(`Mode: ${dryRun ? 'DRY RUN' : 'DELETE'}`);
  console.log(`Days old: ${daysOld}`);
  console.log('=' .repeat(50));
  console.log('');

  const stats = await cleanupIncompleteSessions(dryRun, daysOld);

  console.log('\n' + '='.repeat(50));
  console.log('📊 Cleanup Summary');
  console.log('='.repeat(50));
  console.log(`Sessions deleted: ${stats.sessionsDeleted}`);
  console.log(`Responses deleted: ${stats.responsesDeleted}`);
  console.log(`Response turns deleted: ${stats.responseTurnsDeleted}`);
  console.log(`Session analytics deleted: ${stats.sessionAnalyticsDeleted}`);
  console.log(`Audio files deleted: ${stats.audioFilesDeleted}`);
  
  if (stats.errors.length > 0) {
    console.log(`\n⚠️  Errors encountered: ${stats.errors.length}`);
    stats.errors.forEach((error, idx) => {
      console.log(`  ${idx + 1}. ${error}`);
    });
  } else {
    console.log('\n✅ Cleanup completed successfully!');
  }
}

// 스크립트 실행
main().catch(error => {
  console.error('❌ Unhandled error:', error);
  process.exit(1);
});

