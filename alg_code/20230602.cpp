#include <algorithm>
#include <cstring>
#include <iostream>

using namespace std;

struct Gray {
    int val;
    int cnt;
};

int hexToInt(char c) {
    if (c >= '0' && c <= '9') {
        return c - '0';
    }
    return c - 'A' + 10;
}

char intToHex(int value) {
    if (value < 10) {
        return '0' + value;
    }
    return 'A' + value - 10;
}

bool cmp(Gray a, Gray b) {
    if (a.cnt != b.cnt) {
        return a.cnt > b.cnt;
    }
    return a.val < b.val;
}

int dist(int a, int b) {
    return a > b ? a - b : b - a;
}

int main() {
    int n;
    int width = 0;
    int image[20][20];
    Gray gray[256];

    cin >> n;
    for (int i = 0; i < 256; i++) {
        gray[i].val = i;
        gray[i].cnt = 0;
    }

    for (int i = 0; i < n; i++) {
        char row[41];
        cin >> row;
        width = strlen(row) / 2;

        for (int j = 0; j < width; j++) {
            int value = hexToInt(row[j * 2]) * 16 + hexToInt(row[j * 2 + 1]);
            image[i][j] = value;
            gray[value].cnt++;
        }
    }

    sort(gray, gray + 256, cmp);

    for (int i = 0; i < 16; i++) {
        cout << intToHex(gray[i].val / 16);
        cout << intToHex(gray[i].val % 16);
    }
    cout << '\n';

    for (int i = 0; i < n; i++) {
        for (int j = 0; j < width; j++) {
            int nearest = 0;
            int minDistance = dist(image[i][j], gray[0].val);

            for (int k = 1; k < 16; k++) {
                int currentDistance = dist(image[i][j], gray[k].val);
                if (currentDistance < minDistance) {
                    minDistance = currentDistance;
                    nearest = k;
                }
            }
            cout << intToHex(nearest);
        }
        cout << '\n';
    }

    return 0;
}
