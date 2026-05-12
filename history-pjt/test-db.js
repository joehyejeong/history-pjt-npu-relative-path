// test-db.js
import { initializeDatabase, closeDatabase } from './database/init.js';
import { getAllBasicInfo, getAllInterviews } from './database/models.js';

async function testDatabase() {
    console.log('🚀 데이터베이스 초기화 시작...');

    const success = initializeDatabase();

    if (success) {
        console.log('✅ 데이터베이스 생성 완료!');
        console.log('📁 파일 위치: ./interview_system.db');

        // 데이터 확인
        console.log('\n=== 기본 정보 확인 ===');
        const basicInfo = getAllBasicInfo();
        console.log(`총 ${basicInfo.length}명의 인물이 있습니다.`);
        basicInfo.forEach(person => {
            console.log(`- ${person.name} (${person.era})`);
        });

        console.log('\n=== 인터뷰 정보 확인 ===');
        const interviews = getAllInterviews();
        console.log(`총 ${interviews.length}개의 인터뷰가 있습니다.`);

        // 연결 종료
        closeDatabase();
        console.log('\n🎉 테스트 완료!');
    } else {
        console.log('❌ 데이터베이스 생성 실패');
    }
}

// 실행
testDatabase().catch(console.error);