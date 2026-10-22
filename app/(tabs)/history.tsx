import {
  View, Text, StyleSheet, FlatList, RefreshControl
} from 'react-native';
import { useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { Colors } from '../../constants/colors';
import { getAllAttendance } from '../../services/storage';
import { AttendanceRecord } from '../../types';

export default function HistoryScreen() {
  const [records, setRecords]       = useState<AttendanceRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadRecords = () => setRecords(getAllAttendance());

  useFocusEffect(useCallback(() => { loadRecords(); }, []));

  const onRefresh = () => {
    setRefreshing(true);
    loadRecords();
    setRefreshing(false);
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-KE', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString('en-KE', {
      hour: '2-digit', minute: '2-digit'
    });

  const total = records.length;

  return (
    <View style={styles.container}>

      {/* Summary Banner */}
      {total > 0 && (
        <View style={styles.banner}>
          <View style={styles.bannerStat}>
            <Text style={styles.bannerNumber}>{total}</Text>
            <Text style={styles.bannerLabel}>Sessions Attended</Text>
          </View>
          <View style={styles.bannerDivider} />
          <View style={styles.bannerStat}>
            <Text style={styles.bannerNumber}>
              {records.filter(r => r.confirmed).length}
            </Text>
            <Text style={styles.bannerLabel}>Confirmed</Text>
          </View>
          <View style={styles.bannerDivider} />
          <View style={styles.bannerStat}>
            <Text style={styles.bannerNumber}>
              {records.filter(r => !r.confirmed).length}
            </Text>
            <Text style={styles.bannerLabel}>Pending</Text>
          </View>
        </View>
      )}

      <FlatList
        data={records}
        keyExtractor={item => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.success} />
        }
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyTitle}>No Attendance Yet</Text>
            <Text style={styles.emptyText}>
              Sessions you attend will appear here with full details
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={styles.card}>
            {/* Left accent bar */}
            <View style={[
              styles.accent,
              { backgroundColor: item.confirmed ? Colors.success : Colors.warning }
            ]} />

            <View style={styles.cardContent}>
              {/* Top row */}
              <View style={styles.cardTop}>
                <View style={styles.courseTag}>
                  <Text style={styles.courseTagText}>{item.courseCode}</Text>
                </View>
                <View style={[
                  styles.statusBadge,
                  { backgroundColor: item.confirmed ? Colors.success + '20' : Colors.warning + '20' }
                ]}>
                  <Text style={[
                    styles.statusBadgeText,
                    { color: item.confirmed ? Colors.success : Colors.warning }
                  ]}>
                    {item.confirmed ? '✓ Present' : '⏳ Pending'}
                  </Text>
                </View>
              </View>

              {/* Date and time */}
              <Text style={styles.dateText}>{formatDate(item.timestamp)}</Text>

              {/* Bottom row */}
              <View style={styles.cardBottom}>
                <View style={styles.metaItem}>
                  <Text style={styles.metaIcon}>👨‍🏫</Text>
                  <Text style={styles.metaText}>{item.lecturerId}</Text>
                </View>
                <View style={styles.metaItem}>
                  <Text style={styles.metaIcon}>🕐</Text>
                  <Text style={styles.metaText}>{formatTime(item.timestamp)}</Text>
                </View>
                <View style={styles.metaItem}>
                  <Text style={styles.metaIcon}>#</Text>
                  <Text style={styles.metaText}>{index + 1}</Text>
                </View>
              </View>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: Colors.background },
  banner:             { flexDirection: 'row', backgroundColor: Colors.success, paddingVertical: 16, paddingHorizontal: 8 },
  bannerStat:         { flex: 1, alignItems: 'center' },
  bannerNumber:       { fontSize: 28, fontWeight: '800', color: Colors.surface },
  bannerLabel:        { fontSize: 11, color: 'rgba(255,255,255,0.8)', marginTop: 2, textAlign: 'center' },
  bannerDivider:      { width: 1, backgroundColor: 'rgba(255,255,255,0.3)', marginVertical: 4 },
  list:               { padding: 16, gap: 12, paddingBottom: 32 },
  emptyBox:           { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyIcon:          { fontSize: 48 },
  emptyTitle:         { fontSize: 20, fontWeight: '800', color: Colors.textPrimary },
  emptyText:          { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', paddingHorizontal: 32, lineHeight: 22 },
  card:               { flexDirection: 'row', backgroundColor: Colors.surface, borderRadius: 14, overflow: 'hidden', elevation: 2 },
  accent:             { width: 5 },
  cardContent:        { flex: 1, padding: 14, gap: 8 },
  cardTop:            { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  courseTag:          { backgroundColor: Colors.primary + '15', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  courseTagText:      { fontSize: 15, fontWeight: '800', color: Colors.primary },
  statusBadge:        { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusBadgeText:    { fontSize: 12, fontWeight: '700' },
  dateText:           { fontSize: 13, color: Colors.textPrimary, fontWeight: '600' },
  cardBottom:         { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  metaItem:           { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaIcon:           { fontSize: 13 },
  metaText:           { fontSize: 12, color: Colors.textSecondary },
});
